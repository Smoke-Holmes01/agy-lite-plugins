// Cross-platform CDP launch argument scanner and shortcut patch registry
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const CDP_OPT_IN_SWITCH = '--remote-debugging-port=0';
const PATCHED_SHORTCUTS_FILENAME = '.patched-shortcuts.json';

function hasRemoteDebuggingPortSwitch(commandLine) {
  const raw = String(commandLine || '');
  if (!raw) return false;
  const low = raw.toLowerCase();
  const needle = '--remote-debugging-port';
  let from = 0;
  while (from <= low.length - needle.length) {
    const idx = low.indexOf(needle, from);
    if (idx < 0) return false;
    const prev = idx === 0 ? ' ' : low[idx - 1];
    const afterIdx = idx + needle.length;
    const next = afterIdx >= low.length ? ' ' : low[afterIdx];
    const prevOk = prev === ' ' || prev === '\t' || prev === '"' || prev === "'";
    const nextOk = next === '=' || next === ' ' || next === '\t' || next === '"' || next === "'";
    if (prevOk && nextOk) return true;
    from = idx + needle.length;
  }
  return false;
}

function appendCdpFlagToArguments(rawArgs) {
  const orig = String(rawArgs || '');
  if (hasRemoteDebuggingPortSwitch(orig)) {
    return { args: orig, changed: false };
  }
  const trimmed = orig.trim();
  if (!trimmed) {
    return { args: CDP_OPT_IN_SWITCH, changed: true };
  }
  return { args: `${trimmed} ${CDP_OPT_IN_SWITCH}`, changed: true };
}

function stripCdpFlagFromArguments(rawArgs) {
  const s = String(rawArgs || '');
  if (!s) return { args: '', changed: false };
  const tokens = [];
  let i = 0;
  const len = s.length;
  let removed = false;
  while (i < len) {
    while (i < len && (s[i] === ' ' || s[i] === '\t' || s[i] === '\r' || s[i] === '\n')) i++;
    if (i >= len) break;
    const start = i;
    let inQuote = '';
    while (i < len) {
      const ch = s[i];
      if (inQuote) {
        if (ch === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (ch === inQuote) inQuote = '';
        i++;
      } else {
        if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') break;
        if (ch === '"' || ch === "'") inQuote = ch;
        i++;
      }
    }
    const tok = s.slice(start, i);
    const unquoted =
      (tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))
        ? tok.slice(1, -1)
        : tok;
    if (unquoted.toLowerCase() === CDP_OPT_IN_SWITCH) {
      removed = true;
    } else {
      tokens.push(tok);
    }
  }
  if (!removed) return { args: s, changed: false };
  return { args: tokens.join(' '), changed: true };
}

function isAntigravityShortcutTarget(targetPath) {
  const cleaned = String(targetPath || '').trim().replace(/^"+|"+$/g, '');
  if (!cleaned) return false;
  const parts = cleaned.split(/[\\/]/);
  const base = (parts[parts.length - 1] || '').trim().toLowerCase();
  return base === 'antigravity.exe';
}

function isAntigravityLinuxTarget(targetPath) {
  const cleaned = String(targetPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!cleaned) return false;
  const lowPath = cleaned.replace(/\\/g, '/').toLowerCase();
  if (
    lowPath.includes('antigravity-tools') ||
    lowPath.includes('antigravity_tools') ||
    lowPath.includes('uninstall') ||
    lowPath.includes('agy-lite-plugins') ||
    lowPath.includes('chrome_crashpad_handler') ||
    lowPath.includes('language_server')
  ) {
    return false;
  }
  const parts = lowPath.split('/');
  const base = (parts[parts.length - 1] || '').trim();
  if (!base) return false;
  if (base === 'antigravity') return true;
  if (/^antigravity(?:[-_.][a-z0-9._+-]+)?\.appimage$/i.test(base)) return true;
  return false;
}

function readPatchedShortcutsRecord(pluginDir) {
  if (!pluginDir) return [];
  try {
    const recFile = path.join(pluginDir, PATCHED_SHORTCUTS_FILENAME);
    if (!fs.existsSync(recFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(recFile, 'utf8'));
    const list = Array.isArray(parsed?.patchedPaths) ? parsed.patchedPaths : [];
    return list.filter((p) => typeof p === 'string' && p.length > 0);
  } catch {
    return [];
  }
}

function writePatchedShortcutsRecord(pluginDir, pathsList) {
  if (!pluginDir) return;
  try {
    fs.mkdirSync(pluginDir, { recursive: true });
    const uniq = Array.from(new Set(pathsList.filter((p) => typeof p === 'string' && p.length > 0)));
    const recFile = path.join(pluginDir, PATCHED_SHORTCUTS_FILENAME);
    const tmpFile = `${recFile}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmpFile,
      JSON.stringify({ patchedPaths: uniq, updatedAt: Date.now() }, null, 2) + '\n',
      { encoding: 'utf8', mode: 0o600 }
    );
    fs.renameSync(tmpFile, recFile);
  } catch {}
}

module.exports = {
  CDP_OPT_IN_SWITCH,
  PATCHED_SHORTCUTS_FILENAME,
  hasRemoteDebuggingPortSwitch,
  appendCdpFlagToArguments,
  stripCdpFlagFromArguments,
  isAntigravityShortcutTarget,
  isAntigravityLinuxTarget,
  readPatchedShortcutsRecord,
  writePatchedShortcutsRecord,
};
