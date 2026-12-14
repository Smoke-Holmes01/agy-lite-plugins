import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  DEFAULT_ROOT_DIR,
  createCdpHelpers,
  discoverActivePort,
  isEligibleTarget,
  isPluginEnabledInHostConfig,
  resolvePortFileCandidates,
} from './constants.mjs';
import { PidLockManager, isAutomatedTestRuntime } from './pid-lock.mjs';
import { TelemetrySubsystem } from './telemetry-subsystem.mjs';
import { SessionRegistry } from './session-registry.mjs';
import {
  RpcDispatcher,
  resolveTrustedBroadcastContextId,
  sendFireAndForgetEval,
} from './rpc-dispatcher.mjs';

const require = createRequire(import.meta.url);
const moduleBuilder = require('../injector/module-builder.cjs');

export function resolveSafeWatchDir(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') return '';
  try {
    return typeof fs.realpathSync?.native === 'function'
      ? fs.realpathSync.native(dirPath)
      : fs.realpathSync(dirPath);
  } catch {
    return path.resolve(dirPath);
  }
}

export class AgyLiteDaemon {
  constructor({
    rootDir = DEFAULT_ROOT_DIR,
    overridePort = null,
    portFile = null,
    pollIntervalMs = 3000,
    pidFile = undefined,
    once = false,
    logger = null,
  } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.overridePort = overridePort;
    this.portFile = portFile;
    this.pollIntervalMs = Math.max(500, Number(pollIntervalMs) || 3000);
    this.once = Boolean(once);
    this.logger = typeof logger === 'function' ? logger : (msg) => console.log(`[agy-lite-daemon] ${msg}`);

    this.cdp = createCdpHelpers(this.rootDir);
    const resolvedPidFile = pidFile === undefined ? path.join(this.rootDir, '.daemon.pid') : pidFile;
    this.pidLock = resolvedPidFile ? new PidLockManager({ pidFile: resolvedPidFile }) : null;

    this.running = false;
    this._busy = false;
    this._pendingTick = false;
    this._pollTimer = null;
    this._watchers = [];

    this.telemetrySubsystem = new TelemetrySubsystem({
      rootDir: this.rootDir,
      overridePort: this.overridePort,
      portFile: this.portFile,
      getCdp: () => this.cdp,
      getSessions: () => this.sessionRegistry.sessions,
    });

    this.sessionRegistry = new SessionRegistry({
      cdp: this.cdp,
      onBindingCall: (entry, call) => this.rpcDispatcher.handleBindingCall(entry, call),
      onDocumentChanged: () => this.schedulePoll(120),
      logger: this.logger,
    });

    this.rpcDispatcher = new RpcDispatcher({
      getCdp: () => this.cdp,
      sessionRegistry: this.sessionRegistry,
      telemetrySubsystem: this.telemetrySubsystem,
      onConfigChanged: (cfg) => this.reconcileAllSessions(cfg),
      isStopped: () => !this.running,
    });
  }

  async reconcileEntry(entry, cfg = null) {
    if (!entry || entry.session?.closed) return;
    const config = cfg || this.cdp.readConfig();
    const ctxTarget = resolveTrustedBroadcastContextId(entry);
    const ctxId = ctxTarget.ok ? ctxTarget.contextId : undefined;

    for (const spec of moduleBuilder.MODULE_SPECS) {
      const enabled = moduleBuilder.isModuleEnabled(spec, config);
      if (!enabled) {
        if (entry._injectedHashes[spec.id]) {
          await sendFireAndForgetEval(entry.session, moduleBuilder.buildRemoveExpression(spec.id), ctxId, 5000);
          delete entry._injectedHashes[spec.id];
        }
        continue;
      }
      const codeHash = moduleBuilder.getModuleCodeHash(spec.id);
      if (entry._injectedHashes[spec.id] !== codeHash) {
        const expr = moduleBuilder.buildModuleExpression(spec.id, config);
        if (expr) {
          await sendFireAndForgetEval(entry.session, expr, ctxId, 8000);
          entry._injectedHashes[spec.id] = codeHash;
        }
      }
    }

    const syncExpr = moduleBuilder.buildConfigSyncExpression(config);
    await sendFireAndForgetEval(entry.session, syncExpr, ctxId, 5000);
  }

  async reconcileAllSessions(cfg = null) {
    const config = cfg || this.cdp.readConfig();
    if (config.telemetry === false) {
      this.telemetrySubsystem.releaseIdle(true);
    }
    const tasks = [];
    for (const entry of this.sessionRegistry.listEntries()) {
      tasks.push(this.reconcileEntry(entry, config));
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  }

  async tick() {
    if (!this.running && !this.once) return;
    if (this._busy) {
      this._pendingTick = true;
      return;
    }
    this._busy = true;
    try {
      if (!isPluginEnabledInHostConfig()) {
        this.sessionRegistry.detachAll();
        this.telemetrySubsystem.releaseIdle(true);
        return;
      }

      const port = discoverActivePort(this.overridePort, this.portFile);
      if (!port) {
        this.telemetrySubsystem.releaseIdle(false);
        return;
      }

      let targets = [];
      try {
        targets = await this.cdp.listPages(port, 3000);
      } catch (err) {
        this.logger?.(`[!] listPages(${port}) failed: ${err?.message || err}`);
        this.telemetrySubsystem.releaseIdle(false);
        return;
      }

      const eligible = (Array.isArray(targets) ? targets : []).filter(isEligibleTarget);
      const activeIds = new Set(eligible.map((t) => String(t.id || t.targetId || '')));
      for (const entry of this.sessionRegistry.listEntries()) {
        if (!activeIds.has(entry.pageId)) {
          this.sessionRegistry.detachTarget(entry.pageId);
        }
      }

      const cfg = this.cdp.readConfig();
      for (const target of eligible) {
        const entry = await this.sessionRegistry.attachTarget(target, port);
        if (entry) {
          try {
            await this.reconcileEntry(entry, cfg);
          } catch (err) {
            this.logger?.(`[!] reconcileEntry(${entry.pageId}) failed: ${err?.message || err}`);
          }
        }
      }
      this.telemetrySubsystem.releaseIdle(false);
    } finally {
      this._busy = false;
      if (this._pendingTick && this.running) {
        this._pendingTick = false;
        this.schedulePoll(60);
      }
    }
  }

  schedulePoll(delayMs = this.pollIntervalMs) {
    if (!this.running) return;
    if (this._pollTimer) clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(async () => {
      this._pollTimer = null;
      await this.tick();
      if (this.running) this.schedulePoll(this.pollIntervalMs);
    }, Math.max(50, delayMs));
    if (isAutomatedTestRuntime()) {
      this._pollTimer?.unref?.();
    }
  }

  setupWatchers() {
    const dirsToWatch = new Set([this.rootDir]);
    for (const candidate of this.portFile ? [this.portFile] : resolvePortFileCandidates()) {
      dirsToWatch.add(path.dirname(candidate));
    }
    for (const dir of dirsToWatch) {
      try {
        if (!fs.existsSync(dir)) continue;
        const safeDir = resolveSafeWatchDir(dir);
        const w = fs.watch(safeDir, { persistent: false }, (_ev, filename) => {
          const fn = String(filename || '').toLowerCase();
          if (fn.includes('config.json')) {
            this.cdp.invalidateConfigCache();
            void this.reconcileAllSessions();
          } else if (fn.includes('devtoolsactiveport') || !fn) {
            this.schedulePoll(80);
          }
        });
        w.on('error', () => {});
        this._watchers.push(w);
      } catch {}
    }
  }

  async start() {
    if (this.pidLock && !this.pidLock.acquire()) {
      throw new Error('Failed to acquire daemon PID lock');
    }
    this.cdp.ensureConfigExists();
    this.running = true;
    await this.tick();
    if (this.once) {
      await this.stop(false);
      return;
    }
    this.setupWatchers();
    this.schedulePoll(this.pollIntervalMs);
  }

  async stop(removeInjected = false) {
    this.running = false;
    if (this._pollTimer) {
      clearTimeout(this._pollTimer);
      this._pollTimer = null;
    }
    while (this._watchers.length) {
      const w = this._watchers.pop();
      try { w.close(); } catch {}
    }
    if (removeInjected) {
      const removeExpr = moduleBuilder.buildFullRemoveExpression();
      const tasks = this.sessionRegistry.listEntries().map((entry) => {
        const ctxTarget = resolveTrustedBroadcastContextId(entry);
        return sendFireAndForgetEval(entry.session, removeExpr, ctxTarget.ok ? ctxTarget.contextId : undefined, 3000);
      });
      await Promise.allSettled(tasks);
    }
    this.sessionRegistry.detachAll();
    this.telemetrySubsystem.releaseIdle(true);
    try { await this.telemetrySubsystem.flushUsageDiskCacheAsync?.(); } catch {}
    this.pidLock?.release();
  }
}
