#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createConfigStore } = require('../src/config/store.cjs');
const { readPkgVersionSafe, isSymlinkPathSync, PORT_FILE } = require('../src/utils/fs-safe.cjs');
const { assertNotSymlinkSync, writeFileAtomicSync, isPathWithinRoot } = require('../src/utils/fs-atomic.cjs');

const PLUGIN_NAME = 'agy-lite-plugins';
const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_INSTALL_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', PLUGIN_NAME);

const RUNTIME_ENTRIES = [
  'package.json',
  'plugin.json',
  'inject.js',
  'remove.js',
  'LICENSE',
  'NOTICE',
  'THIRD_PARTY_NOTICES.md',
  'README.md',
  'assets',
  'src',
  'sidecars',
  'tools',
  'vendor',
];

const DATA_PRESERVE_NAMES = new Set(['config.json', 'project-partitions.json']);

function parseCliArgs(argv = process.argv.slice(2)) {
  let action = '';
  let targetDir = '';
  let configFile = '';
  let keepData = false;
  let noDaemon = false;
  let noShortcuts = false;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--install') action = 'install';
    else if (a === '--uninstall') action = 'uninstall';
    else if (a === '--status') action = 'status';
    else if (a === '--target' && argv[i + 1]) targetDir = path.resolve(argv[++i]);
    else if (a === '--config-file' && argv[i + 1]) configFile = path.resolve(argv[++i]);
    else if (a === '--keep-data') keepData = true;
    else if (a === '--no-daemon') noDaemon = true;
    else if (a === '--no-shortcuts') noShortcuts = true;
    else if (a === '--json') json = true;
  }
  if (!action) action = 'status';
  return {
    action,
    targetDir: targetDir || DEFAULT_INSTALL_DIR,
    configFile,
    keepData,
    noDaemon,
    noShortcuts,
    json,
  };
}

function resolveHostConfigPath(opts) {
  if (opts.configFile) return opts.configFile;
  const isDefault = path.resolve(opts.targetDir).toLowerCase() === path.resolve(DEFAULT_INSTALL_DIR).toLowerCase();
  if (isDefault) {
    return path.join(os.homedir(), '.gemini', 'config', 'config.json');
  }
  return '';
}

function copyTreeNoSymlinks(srcPath, dstPath, rootBoundary) {
  const st = fs.lstatSync(srcPath);
  if (st.isSymbolicLink()) return;
  assertNotSymlinkSync(dstPath, rootBoundary);

  if (st.isDirectory()) {
    fs.mkdirSync(dstPath, { recursive: true });
    for (const entry of fs.readdirSync(srcPath, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.name === '.daemon.pid' || entry.name === 'config.json' || entry.name === 'project-partitions.json') continue;
      copyTreeNoSymlinks(path.join(srcPath, entry.name), path.join(dstPath, entry.name), rootBoundary);
    }
    return;
  }

  if (st.isFile()) {
    const buf = fs.readFileSync(srcPath);
    writeFileAtomicSync(dstPath, buf, { mode: 0o600 });
  }
}

function readDaemonPidStatus(targetDir) {
  const pidFile = path.join(targetDir, '.daemon.pid');
  try {
    const st = fs.lstatSync(pidFile);
    if (st.isSymbolicLink() || !st.isFile()) return { pidFile, running: false, pid: null };
    const parsed = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
    const pid = Number(parsed?.pid);
    if (!Number.isInteger(pid) || pid <= 0) return { pidFile, running: false, pid: null };
    try {
      process.kill(pid, 0);
      return { pidFile, running: true, pid };
    } catch (err) {
      return { pidFile, running: Boolean(err && err.code === 'EPERM'), pid };
    }
  } catch {
    return { pidFile, running: false, pid: null };
  }
}

function stopDaemonIfRunning(targetDir) {
  const st = readDaemonPidStatus(targetDir);
  if (st.running && st.pid) {
    try {
      process.kill(st.pid, 'SIGTERM');
    } catch {}
  }
  try {
    if (fs.existsSync(st.pidFile) && !fs.lstatSync(st.pidFile).isSymbolicLink()) {
      fs.unlinkSync(st.pidFile);
    }
  } catch {}
  return st.running;
}

function updateHostPluginRegistry(hostConfigPath, enabled) {
  if (!hostConfigPath) return false;
  try {
    if (isSymlinkPathSync(hostConfigPath) || isSymlinkPathSync(path.dirname(hostConfigPath))) return false;
    let obj = {};
    if (fs.existsSync(hostConfigPath)) {
      obj = JSON.parse(fs.readFileSync(hostConfigPath, 'utf8').replace(/^\uFEFF/, ''));
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
    }
    if (!obj.plugins || typeof obj.plugins !== 'object' || Array.isArray(obj.plugins)) {
      obj.plugins = {};
    }
    if (enabled === null) {
      delete obj.plugins[PLUGIN_NAME];
    } else {
      obj.plugins[PLUGIN_NAME] = {
        ...(obj.plugins[PLUGIN_NAME] && typeof obj.plugins[PLUGIN_NAME] === 'object' ? obj.plugins[PLUGIN_NAME] : {}),
        enabled: Boolean(enabled),
      };
    }
    writeFileAtomicSync(hostConfigPath, JSON.stringify(obj, null, 2) + '\n');
    return true;
  } catch {
    return false;
  }
}

function removeTreeSafe(dirPath, keepData = false) {
  if (!fs.existsSync(dirPath)) return;
  const st = fs.lstatSync(dirPath);
  if (st.isSymbolicLink() || !st.isDirectory()) return;

  if (!keepData) {
    fs.rmSync(dirPath, { recursive: true, force: true });
    return;
  }

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (DATA_PRESERVE_NAMES.has(entry.name)) continue;
    const child = path.join(dirPath, entry.name);
    fs.rmSync(child, { recursive: true, force: true });
  }
}

function install(opts) {
  const targetDir = path.resolve(opts.targetDir);
  if (isSymlinkPathSync(targetDir)) {
    throw new Error(`Refusing install into symlink path: ${targetDir}`);
  }
  fs.mkdirSync(targetDir, { recursive: true });
  if (isSymlinkPathSync(targetDir)) {
    throw new Error(`Refusing install into symlink path: ${targetDir}`);
  }

  for (const name of RUNTIME_ENTRIES) {
    const src = path.join(REPO_ROOT, name);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(targetDir, name);
    if (!isPathWithinRoot(targetDir, dst)) {
      throw new Error(`Resolved path outside target dir: ${dst}`);
    }
    copyTreeNoSymlinks(src, dst, targetDir);
  }

  const store = createConfigStore({ rootDir: targetDir });
  const { config: cfg } = store.ensureConfigExists();

  const hostConfigPath = resolveHostConfigPath(opts);
  const hostRegistered = updateHostPluginRegistry(hostConfigPath, true);

  let daemonSpawned = false;
  if (!opts.noDaemon) {
    stopDaemonIfRunning(targetDir);
    const mainScript = path.join(targetDir, 'sidecars', 'daemon', 'main.mjs');
    if (fs.existsSync(mainScript)) {
      const child = spawn(process.execPath, [mainScript, '--root', targetDir], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      daemonSpawned = true;
    }
  }

  let shortcutsResult = { skipped: true };
  if (!opts.noShortcuts) {
    try {
      const guard = require('../src/platform/shortcut-guard.cjs');
      if (typeof guard.ensureAntigravityShortcutsCdpFlag === 'function') {
        shortcutsResult = { skipped: false, ...guard.ensureAntigravityShortcutsCdpFlag({ pluginDir: targetDir }) };
      }
    } catch {}
  }

  return {
    ok: true,
    action: 'install',
    plugin: PLUGIN_NAME,
    version: readPkgVersionSafe(path.join(targetDir, 'package.json')),
    targetDir,
    configFile: store.CONFIG_FILE,
    config: cfg,
    hostRegistered,
    daemonSpawned,
    shortcuts: shortcutsResult,
  };
}

function status(opts) {
  const targetDir = path.resolve(opts.targetDir);
  const installed = fs.existsSync(path.join(targetDir, 'plugin.json')) && fs.existsSync(path.join(targetDir, 'package.json'));
  const store = createConfigStore({ rootDir: targetDir });
  const hasConfig = fs.existsSync(store.CONFIG_FILE);
  const hasPartitions = fs.existsSync(store.PARTITIONS_FILE);
  const cfg = hasConfig ? store.readConfig() : null;
  const daemon = readDaemonPidStatus(targetDir);

  let cdpPort = null;
  try {
    const raw = fs.readFileSync(PORT_FILE, 'utf8');
    const p = parseInt(raw.split(/\r?\n/)[0].trim(), 10);
    if (Number.isInteger(p) && p > 0 && p <= 65535) cdpPort = p;
  } catch {}

  return {
    ok: true,
    action: 'status',
    plugin: PLUGIN_NAME,
    installed,
    targetDir,
    version: installed ? readPkgVersionSafe(path.join(targetDir, 'package.json')) : '',
    hasConfig,
    hasPartitions,
    config: cfg,
    daemon,
    cdpPort,
  };
}

function uninstall(opts) {
  const targetDir = path.resolve(opts.targetDir);
  const stoppedDaemon = stopDaemonIfRunning(targetDir);
  let shortcutsRestored = { skipped: true };
  if (!opts.noShortcuts) {
    try {
      const guard = require('../src/platform/shortcut-guard.cjs');
      if (typeof guard.restoreAntigravityShortcutsCdpFlag === 'function') {
        shortcutsRestored = { skipped: false, ...guard.restoreAntigravityShortcutsCdpFlag({ pluginDir: targetDir }) };
      }
    } catch {}
  }
  const hostConfigPath = resolveHostConfigPath(opts);
  const hostUnregistered = updateHostPluginRegistry(hostConfigPath, null);
  const existed = fs.existsSync(targetDir);
  if (existed) {
    removeTreeSafe(targetDir, opts.keepData);
  }
  return {
    ok: true,
    action: 'uninstall',
    plugin: PLUGIN_NAME,
    targetDir,
    existed,
    keepData: opts.keepData,
    stoppedDaemon,
    shortcutsRestored,
    hostUnregistered,
  };
}

function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  let res;
  if (opts.action === 'install') res = install(opts);
  else if (opts.action === 'uninstall') res = uninstall(opts);
  else res = status(opts);

  if (opts.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    if (opts.action === 'install') {
      console.log(`[${PLUGIN_NAME}] Installed v${res.version} at ${res.targetDir} (daemon=${res.daemonSpawned ? 'started' : 'skipped'})`);
    } else if (opts.action === 'uninstall') {
      console.log(`[${PLUGIN_NAME}] Uninstalled from ${res.targetDir} (keepData=${res.keepData})`);
    } else {
      console.log(`[${PLUGIN_NAME}] installed=${res.installed} version=${res.version || '-'} daemon=${res.daemon.running ? `pid:${res.daemon.pid}` : 'stopped'} cdpPort=${res.cdpPort || '-'}`);
    }
  }
  return res;
}

if (require.main === module) {
  try {
    runCli();
  } catch (err) {
    console.error(`[${PLUGIN_NAME}] error: ${err?.message || err}`);
    process.exitCode = 1;
  }
}

module.exports = {
  PLUGIN_NAME,
  DEFAULT_INSTALL_DIR,
  parseCliArgs,
  install,
  status,
  uninstall,
  runCli,
};
