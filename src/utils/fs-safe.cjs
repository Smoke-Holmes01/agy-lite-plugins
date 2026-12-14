// Safe filesystem utilities, hashing, and platform path constants (L0, zero internal deps)
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const IS_MAC = process.platform === 'darwin';
const IS_WIN = process.platform === 'win32';
const IS_LINUX = process.platform === 'linux';

const APP_DATA = IS_MAC
  ? path.join(os.homedir(), 'Library', 'Application Support')
  : IS_WIN
  ? process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');

const PORT_FILE = path.join(APP_DATA, 'Antigravity', 'DevToolsActivePort');
const DEFAULT_MAX_SAFE_FILE_BYTES = 1024 * 1024;

const SECRET_TOKEN_RE =
  /(sk-[A-Za-z0-9_\-]{6,}|AIza[A-Za-z0-9_\-]{12,}|xai-[A-Za-z0-9_\-]{8,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|gsk_[A-Za-z0-9_\-]{12,}|hf_[A-Za-z0-9]{12,}|pplx-[A-Za-z0-9_\-]{12,}|nvapi-[A-Za-z0-9_\-]{12,}|Bearer\s+[A-Za-z0-9._\-:+\/=]{8,}|x-(?:goog-)?api-key\s*[:=]\s*[^\s"';,}]{8,})/gi;
const URL_SECRET_QUERY_RE = /([?&](?:token|auth|signature|key|secret)=)[^&\s#"']+/gi;

function sanitizeSecretText(text) {
  return String(text || '')
    .replace(/(https?|socks(?:4a?|5h?)?):\/\/[^/\s:@]+:[^/\s@]+@/gi, '$1://***@')
    .replace(URL_SECRET_QUERY_RE, '$1<REDACTED>')
    .replace(SECRET_TOKEN_RE, '***REDACTED***');
}

function readPkgVersionSafe(rootDir, fallback = '1.0.0') {
  try {
    const pkgPath = path.join(rootDir || path.resolve(__dirname, '..', '..'), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg && typeof pkg.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch {}
  return fallback;
}

function isSymlinkPathSync(targetPath) {
  try {
    return fs.lstatSync(targetPath).isSymbolicLink();
  } catch (err) {
    if (err && err.code === 'ENOENT') return false;
    return true;
  }
}

function normalizeFsComparePath(p) {
  const resolved = path.resolve(String(p || ''));
  return IS_WIN ? resolved.toLowerCase() : resolved;
}

const WIN_TRUSTED_GEMINI_SUBDIRS = ['config', 'antigravity', 'antigravity-cli'];
const WIN_SYSTEM_SENSITIVE_DIR_RE =
  /^[a-z]:[\\/](?:windows|programdata|system volume information|\$recycle\.bin)(?:[\\/]|$)/i;

function resolveTrustedWindowsGeminiRootJunction(
  dirPath,
  { platform = process.platform, fsImpl = fs, homeDir = os.homedir() } = {}
) {
  if (platform !== 'win32') return null;
  const normDir = path.resolve(String(dirPath || '')).toLowerCase();
  const geminiRoot = path.join(path.resolve(homeDir), '.gemini');
  const matched = WIN_TRUSTED_GEMINI_SUBDIRS.some(
    (sub) => path.resolve(path.join(geminiRoot, sub)).toLowerCase() === normDir
  );
  if (!matched) return null;
  try {
    const lst = fsImpl.lstatSync(dirPath);
    if (!lst || !lst.isSymbolicLink()) return null;
    const st = fsImpl.statSync(dirPath);
    if (!st || !st.isDirectory()) return null;
    const rawReal =
      typeof fsImpl.realpathSync?.native === 'function'
        ? fsImpl.realpathSync.native(dirPath)
        : fsImpl.realpathSync(dirPath);
    const real = String(rawReal || '').replace(/^\\\\\?\\(?=[a-zA-Z]:\\)/, '');
    if (!real || real.startsWith('\\\\') || WIN_SYSTEM_SENSITIVE_DIR_RE.test(real)) return null;
    return real;
  } catch {
    return null;
  }
}

function isTrustedWindowsGeminiRootJunction(dirPath, opts = {}) {
  return Boolean(resolveTrustedWindowsGeminiRootJunction(dirPath, opts));
}

function assertSafeRegularFileSync(filePath, maxBytes = DEFAULT_MAX_SAFE_FILE_BYTES, opts = null) {
  const resolved = path.resolve(String(filePath || ''));
  if (!resolved) throw new Error('Empty file path');
  const rawParentDir = path.dirname(resolved);
  const parentDir = resolveTrustedWindowsGeminiRootJunction(rawParentDir) || rawParentDir;
  const parentStat = fs.lstatSync(parentDir);
  if (parentStat.isSymbolicLink() || !parentStat.isDirectory()) {
    throw new Error(`Refusing symbolic link or non-directory parent: ${rawParentDir}`);
  }
  const st = fs.lstatSync(resolved);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Refusing symbolic link or non-regular file: ${resolved}`);
  }
  if (!opts || opts.checkRealpath !== false) {
    try {
      const real = fs.realpathSync(resolved);
      const realParent = fs.realpathSync(parentDir);
      const expected = path.join(realParent, path.basename(resolved));
      if (normalizeFsComparePath(real) !== normalizeFsComparePath(expected)) {
        throw new Error(`Refusing reparse point or redirected file: ${resolved}`);
      }
    } catch (err) {
      if (err && /Refusing /.test(String(err.message || ''))) throw err;
    }
  }
  if (Number.isFinite(maxBytes) && maxBytes > 0 && st.size > maxBytes) {
    throw new Error(`Refusing oversized file (${st.size} > ${maxBytes} bytes): ${resolved}`);
  }
  return { resolved, stat: st };
}

function writeFileAtomicNoSymlinkSync(filePath, data, opts = null) {
  const rawResolved = path.resolve(String(filePath || ''));
  const rawDir = path.dirname(rawResolved);
  const trustedDir = resolveTrustedWindowsGeminiRootJunction(rawDir);
  const dir = trustedDir || rawDir;
  const resolved = trustedDir ? path.join(dir, path.basename(rawResolved)) : rawResolved;
  const ensureDir = Boolean(opts && opts.mkdir);
  const maxBytes = opts && opts.maxBytes !== undefined ? opts.maxBytes : DEFAULT_MAX_SAFE_FILE_BYTES;
  const mode = (opts && opts.mode) || 0o600;
  const doFsync = !opts || opts.fsync !== false;
  const checkExistingRegular = !opts || opts.checkExistingRegular !== false;

  if (ensureDir) {
    if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link path: ${resolved}`);
    }
    fs.mkdirSync(dir, { recursive: true });
    if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link path: ${resolved}`);
    }
  } else {
    const dirStat = fs.lstatSync(dir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      throw new Error(`Refusing symbolic link directory: ${dir}`);
    }
    if (isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link path: ${resolved}`);
    }
  }

  if (checkExistingRegular && fs.existsSync(resolved)) {
    assertSafeRegularFileSync(resolved, maxBytes);
  }

  const tmpPath = path.join(
    dir,
    `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'wx', mode);
    if (Buffer.isBuffer(data)) {
      fs.writeFileSync(fd, data);
    } else {
      fs.writeFileSync(fd, String(data), 'utf8');
    }
    if (doFsync) {
      try {
        fs.fsyncSync(fd);
      } catch {}
    }
    fs.closeSync(fd);
    fd = null;
    try {
      fs.chmodSync(tmpPath, mode);
    } catch {}

    let renamed = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
        throw new Error(`Refusing symbolic link path: ${resolved}`);
      }
      if (checkExistingRegular && fs.existsSync(resolved)) {
        assertSafeRegularFileSync(resolved, maxBytes);
      }
      try {
        fs.renameSync(tmpPath, resolved);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (!IS_WIN || !['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(err && err.code)) {
          throw err;
        }
        if (attempt < 2) {
          try {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt === 0 ? 15 : 40);
          } catch {}
        }
      }
    }
    if (!renamed) throw lastErr;
    try {
      fs.chmodSync(resolved, mode);
    } catch {}
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

function getFileSig(filePath) {
  const st = fs.statSync(filePath);
  return `${st.mtimeMs}:${st.size}`;
}

function sha256Text(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function computeHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function serializeJsonForEval(val) {
  const raw = JSON.stringify(val === undefined ? null : val);
  return String(raw).replace(/[<>/\u2028\u2029]/g, (ch) =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

module.exports = {
  IS_MAC,
  IS_WIN,
  IS_LINUX,
  APP_DATA,
  PORT_FILE,
  readPkgVersionSafe,
  isSymlinkPathSync,
  resolveTrustedWindowsGeminiRootJunction,
  isTrustedWindowsGeminiRootJunction,
  normalizeFsComparePath,
  assertSafeRegularFileSync,
  writeFileAtomicNoSymlinkSync,
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
  sanitizeSecretText,
};
