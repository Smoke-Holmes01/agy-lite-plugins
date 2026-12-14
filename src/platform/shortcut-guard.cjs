// Cross-platform Antigravity shortcut CDP flag patcher & uninstaller facade
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  PATCHED_SHORTCUTS_FILENAME,
  appendCdpFlagToArguments,
  stripCdpFlagFromArguments,
  isAntigravityShortcutTarget,
  readPatchedShortcutsRecord,
  writePatchedShortcutsRecord,
} = require('./shortcut-flags.cjs');
const {
  runWindowsShortcutAdapter,
  runWindowsShortcutAdapterAsync,
} = require('./win-lnk.cjs');
const {
  ensureLinuxDesktopShortcutsCdpFlag,
  restoreLinuxDesktopShortcutsCdpFlag,
} = require('./linux-desktop.cjs');

async function ensureAntigravityShortcutsCdpFlagAsync(opts = {}) {
  const effectivePlatform = opts.platformOverride || process.platform;
  if (effectivePlatform === 'linux' && typeof opts.shortcutAdapter !== 'function') {
    return ensureLinuxDesktopShortcutsCdpFlag(opts);
  }
  const isWinPlatform = effectivePlatform === 'win32';
  if (!isWinPlatform && typeof opts.shortcutAdapter !== 'function') {
    return { supported: false, scanned: 0, matched: 0, patched: [], alreadySet: [], skipped: [] };
  }
  try {
    const adapter =
      typeof opts.shortcutAdapter === 'function'
        ? await opts.shortcutAdapter(opts.searchDirs || null, [])
        : await runWindowsShortcutAdapterAsync(opts.searchDirs || null, []);
    const entries = Array.isArray(adapter?.entries) ? adapter.entries : [];
    const updates = [];
    const alreadySet = [];
    let matched = 0;
    for (const item of entries) {
      if (!item || !isAntigravityShortcutTarget(item.targetPath)) continue;
      matched += 1;
      const next = appendCdpFlagToArguments(item.arguments);
      if (next.changed) updates.push({ lnkPath: item.lnkPath, arguments: next.args });
      else alreadySet.push(item.lnkPath);
    }
    const writeRes = updates.length > 0 ? await adapter.applyUpdates(updates) : { applied: [], skipped: [] };
    if (opts.pluginDir && writeRes.applied.length > 0) {
      const prev = readPatchedShortcutsRecord(opts.pluginDir);
      writePatchedShortcutsRecord(opts.pluginDir, [...prev, ...writeRes.applied]);
    }
    return {
      supported: true,
      scanned: entries.length,
      matched,
      patched: writeRes.applied,
      alreadySet,
      skipped: writeRes.skipped,
    };
  } catch (err) {
    return {
      supported: true,
      scanned: 0,
      matched: 0,
      patched: [],
      alreadySet: [],
      skipped: [],
      error: String(err && err.message ? err.message : err),
    };
  }
}

function ensureAntigravityShortcutsCdpFlag(opts = {}) {
  const effectivePlatform = opts.platformOverride || process.platform;
  if (effectivePlatform === 'linux' && typeof opts.shortcutAdapter !== 'function') {
    return ensureLinuxDesktopShortcutsCdpFlag(opts);
  }
  const isWinPlatform = effectivePlatform === 'win32';
  if (!isWinPlatform && typeof opts.shortcutAdapter !== 'function') {
    return { supported: false, scanned: 0, matched: 0, patched: [], alreadySet: [], skipped: [] };
  }
  try {
    const adapter =
      typeof opts.shortcutAdapter === 'function'
        ? opts.shortcutAdapter(opts.searchDirs || null, [])
        : runWindowsShortcutAdapter(opts.searchDirs || null, []);
    const entries = Array.isArray(adapter?.entries) ? adapter.entries : [];
    const updates = [];
    const alreadySet = [];
    let matched = 0;
    for (const item of entries) {
      if (!item || !isAntigravityShortcutTarget(item.targetPath)) continue;
      matched += 1;
      const next = appendCdpFlagToArguments(item.arguments);
      if (next.changed) updates.push({ lnkPath: item.lnkPath, arguments: next.args });
      else alreadySet.push(item.lnkPath);
    }
    const writeRes = updates.length > 0 ? adapter.applyUpdates(updates) : { applied: [], skipped: [] };
    if (opts.pluginDir && writeRes.applied.length > 0) {
      const prev = readPatchedShortcutsRecord(opts.pluginDir);
      writePatchedShortcutsRecord(opts.pluginDir, [...prev, ...writeRes.applied]);
    }
    return {
      supported: true,
      scanned: entries.length,
      matched,
      patched: writeRes.applied,
      alreadySet,
      skipped: writeRes.skipped,
    };
  } catch (err) {
    return {
      supported: true,
      scanned: 0,
      matched: 0,
      patched: [],
      alreadySet: [],
      skipped: [],
      error: String(err && err.message ? err.message : err),
    };
  }
}

function restoreAntigravityShortcutsCdpFlag(opts = {}) {
  const effectivePlatform = opts.platformOverride || process.platform;
  if (effectivePlatform === 'linux' && typeof opts.shortcutAdapter !== 'function') {
    return restoreLinuxDesktopShortcutsCdpFlag(opts);
  }
  const isWinPlatform = effectivePlatform === 'win32';
  if (!isWinPlatform && typeof opts.shortcutAdapter !== 'function') {
    return { supported: false, restored: [], skipped: [] };
  }
  try {
    const recorded = opts.pluginDir ? readPatchedShortcutsRecord(opts.pluginDir) : [];
    const adapter =
      typeof opts.shortcutAdapter === 'function'
        ? opts.shortcutAdapter(opts.searchDirs || null, recorded)
        : runWindowsShortcutAdapter(opts.searchDirs || null, recorded);
    const entries = Array.isArray(adapter?.entries) ? adapter.entries : [];
    const updates = [];
    for (const item of entries) {
      if (!item || !isAntigravityShortcutTarget(item.targetPath)) continue;
      const next = stripCdpFlagFromArguments(item.arguments);
      if (next.changed) updates.push({ lnkPath: item.lnkPath, arguments: next.args });
    }
    const writeRes = updates.length > 0 ? adapter.applyUpdates(updates) : { applied: [], skipped: [] };
    if (opts.pluginDir) {
      try {
        const recFile = path.join(opts.pluginDir, PATCHED_SHORTCUTS_FILENAME);
        if (fs.existsSync(recFile)) fs.unlinkSync(recFile);
      } catch {}
    }
    return { supported: true, restored: writeRes.applied, skipped: writeRes.skipped };
  } catch (err) {
    return {
      supported: true,
      restored: [],
      skipped: [],
      error: String(err && err.message ? err.message : err),
    };
  }
}

module.exports = {
  ensureAntigravityShortcutsCdpFlagAsync,
  ensureAntigravityShortcutsCdpFlag,
  restoreAntigravityShortcutsCdpFlag,
};
