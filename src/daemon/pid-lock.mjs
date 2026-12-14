import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileAtomicSync, canonicalRealpathSync } from './fs-atomic.mjs';

export const WINDOWS_DAEMON_IMAGE_RE =
  /^(?:node|nodejs|agy-lite-plugins|antigravity|electron|agy)(?:\.exe)?$/i;

export const DAEMON_SHUTDOWN_SIGNALS = Object.freeze(['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']);

export function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

export function isAutomatedTestRuntime() {
  if (process.env.NODE_ENV === 'test') return true;
  if (process.env.NODE_TEST_CONTEXT) return true;
  return Array.isArray(process.execArgv) && process.execArgv.some((a) => a === '--test' || a.startsWith('--test-'));
}

export function isAgyLiteDaemonCommandLine(commandLine) {
  const cmd = String(commandLine || '').replace(/\\/g, '/').trim().toLowerCase();
  if (!cmd || /--type=/.test(cmd)) return false;
  if (cmd.includes('agy-lite-plugins') && /(?:sidecars\/daemon\/main\.mjs|src\/daemon\/daemon\.mjs)\b/.test(cmd)) {
    return true;
  }
  return false;
}

export function parseTasklistCsvImageName(csvOutput, expectedPid) {
  const targetPid = Number(expectedPid);
  if (!Number.isInteger(targetPid) || targetPid <= 0) return '';
  for (const rawLine of String(csvOutput || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.startsWith('"')) continue;
    const fields = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i += 1; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        fields.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    fields.push(cur);
    if (fields.length >= 2 && Number(fields[1].trim()) === targetPid) {
      return String(fields[0] || '').trim();
    }
  }
  return '';
}

export function probeWindowsProcessImageNameSync(pid, execFn = execFileSync) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return { status: 'exited', imageName: '' };
  try {
    const out = execFn('tasklist', ['/FI', `PID eq ${n}`, '/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const imageName = parseTasklistCsvImageName(out, n);
    return imageName ? { status: 'alive', imageName } : { status: 'exited', imageName: '' };
  } catch {
    return { status: 'unknown', imageName: '' };
  }
}

export function verifyDaemonPidLockToken(pidFile, expectedPid, currentOwnerToken = '') {
  const targetPid = Number(expectedPid);
  if (!pidFile || !Number.isInteger(targetPid) || targetPid <= 0) return false;
  try {
    const st = fs.lstatSync(pidFile);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    const raw = fs.readFileSync(pidFile, 'utf8').trim();
    if (!raw || !raw.startsWith('{')) return false;
    const parsed = JSON.parse(raw);
    if (Number(parsed?.pid) !== targetPid) return false;
    const token = typeof parsed?.token === 'string' ? parsed.token.trim() : '';
    if (!token) return false;
    if (currentOwnerToken && token === currentOwnerToken) return false;
    return true;
  } catch {
    return false;
  }
}

export function isMainEntry(argv1, moduleFilename) {
  if (!argv1 || !moduleFilename) return false;
  let selfPath = String(moduleFilename);
  if (selfPath.startsWith('file://')) {
    try { selfPath = fileURLToPath(selfPath); } catch { return false; }
  }
  let resolvedArgv, resolvedSelf;
  try { resolvedArgv = canonicalRealpathSync(argv1); } catch { resolvedArgv = path.resolve(argv1); }
  try { resolvedSelf = canonicalRealpathSync(selfPath); } catch { resolvedSelf = path.resolve(selfPath); }
  if (process.platform === 'win32') {
    return resolvedArgv.replace(/^\\\\\?\\/, '').toLowerCase() === resolvedSelf.replace(/^\\\\\?\\/, '').toLowerCase();
  }
  return resolvedArgv === resolvedSelf;
}

export function registerDaemonShutdownSignals(daemon, opts = {}) {
  const proc = opts.proc || process;
  const exitFn = typeof opts.exit === 'function' ? opts.exit : (code) => proc.exit(code);
  let shuttingDown = false;
  let shutdownPromise = null;
  const shutdown = () => {
    if (shuttingDown) return shutdownPromise;
    shuttingDown = true;
    shutdownPromise = Promise.resolve()
      .then(() => daemon?.stop?.(false))
      .catch(() => {})
      .finally(() => { exitFn(0); });
    return shutdownPromise;
  };
  const listeners = [];
  for (const sig of DAEMON_SHUTDOWN_SIGNALS) {
    const handler = () => { void shutdown(); };
    proc.on(sig, handler);
    listeners.push({ sig, handler });
  }
  return {
    shutdown,
    dispose() {
      if (typeof proc.off === 'function') {
        for (const { sig, handler } of listeners) proc.off(sig, handler);
      }
    },
  };
}

export class PidLockManager {
  constructor({ pidFile = '', ownerToken = '' } = {}) {
    this.pidFile = pidFile;
    this.ownerToken = ownerToken || crypto.randomBytes(12).toString('hex');
  }

  acquire() {
    if (!this.pidFile) return true;
    try {
      if (fs.existsSync(this.pidFile)) {
        const st = fs.lstatSync(this.pidFile);
        if (!st.isSymbolicLink() && st.isFile()) {
          const old = JSON.parse(fs.readFileSync(this.pidFile, 'utf8'));
          const oldPid = Number(old?.pid);
          if (Number.isInteger(oldPid) && oldPid > 0 && oldPid !== process.pid && isPidAlive(oldPid)) {
            let safeToSignal = false;
            if (process.platform === 'win32') {
              const probe = probeWindowsProcessImageNameSync(oldPid);
              safeToSignal = WINDOWS_DAEMON_IMAGE_RE.test(probe.imageName || '');
            } else {
              safeToSignal = true;
            }
            if (safeToSignal) {
              try { process.kill(oldPid, 'SIGTERM'); } catch {}
            }
          }
        }
      }
    } catch {}
    try {
      writeFileAtomicSync(this.pidFile, JSON.stringify({ pid: process.pid, token: this.ownerToken, startedAt: new Date().toISOString() }, null, 2) + '\n');
      return true;
    } catch {
      return false;
    }
  }

  isOwner() {
    if (!this.pidFile) return true;
    try {
      const st = fs.lstatSync(this.pidFile);
      if (st.isSymbolicLink() || !st.isFile()) return false;
      const parsed = JSON.parse(fs.readFileSync(this.pidFile, 'utf8'));
      return Number(parsed?.pid) === process.pid && parsed?.token === this.ownerToken;
    } catch {
      return false;
    }
  }

  release() {
    if (!this.pidFile) return;
    try {
      if (this.isOwner()) fs.unlinkSync(this.pidFile);
    } catch {}
  }
}
