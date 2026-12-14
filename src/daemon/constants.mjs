import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cdpTransport from '../cdp/transport.cjs';
import schema from '../config/schema.cjs';
import configStore from '../config/store.cjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_ROOT_DIR = path.resolve(__dirname, '../..');
export const SETTING_BINDING = '__agLiteSettingCall';
export const PARTITIONS_BINDING = '__agLitePartitionsCall';
export const METRICS_BINDING = '__agLiteMetricsCall';
export const ALLOWED_BINDINGS = Object.freeze([
  SETTING_BINDING,
  PARTITIONS_BINDING,
  METRICS_BINDING,
]);

export const PARTITIONS_MAX_PAYLOAD_BYTES = schema.PARTITIONS_MAX_BYTES;
export const SETTING_MAX_PAYLOAD_BYTES = 16384;
export const METRICS_MAX_PAYLOAD_BYTES = 8192;

export const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const RPC_ROUTE_STORAGE = new AsyncLocalStorage();
export const USAGE_CACHE_MAX_BYTES = 4 * 1024 * 1024;
export const USAGE_CACHE_MAX_PER_SCOPE = 1200;
export const USAGE_CACHE_MAX_SCOPES = 32;
export const USAGE_CACHE_MAX_TOTAL_RECORDS = 2400;
export const LOCAL_COLD_WAKEUP_CAP = 12;
export const FORBIDDEN_SCOPE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

export function createCdpHelpers(rootDir = DEFAULT_ROOT_DIR) {
  const store = configStore.createConfigStore({ rootDir });
  return {
    rootDir,
    SETTING_BINDING,
    PARTITIONS_BINDING,
    METRICS_BINDING,
    ...cdpTransport,
    ...store,
    normalizeConfig: schema.normalizeConfig,
    DEFAULT_CONFIG: schema.DEFAULT_CONFIG,
    shouldEnableProjectPartitions: (cfg) => schema.normalizeConfig(cfg).projectPartitions !== false,
    readProjectPartitionsData: () => store.readPartitionsData(),
    writeProjectPartitionsData: (data) => store.writePartitionsData(data),
  };
}

export const defaultCdp = createCdpHelpers(DEFAULT_ROOT_DIR);

export function resolveUsageCachePath(customPath = null) {
  if (typeof customPath === 'string' && customPath.trim()) {
    return path.resolve(customPath.trim());
  }
  const envPath =
    typeof process.env.AG_LITE_USAGE_CACHE_PATH === 'string'
      ? process.env.AG_LITE_USAGE_CACHE_PATH.trim()
      : '';
  if (envPath) {
    return path.resolve(envPath);
  }
  return path.join(os.homedir(), '.gemini', 'config', 'agy-lite-usage-rollup-cache.json');
}

export function resolvePortFileCandidates() {
  const candidates = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    candidates.push(path.join(appData, 'Antigravity', 'DevToolsActivePort'));
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    candidates.push(path.join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }
  return candidates;
}

const _portFileCache = new Map();
const _hostCfgEnabledCache = new Map();

function _setBoundedFileCache(map, key, val, limit = 16) {
  if (map.has(key)) map.delete(key);
  else if (map.size >= limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, val);
}

export function discoverActivePort(overridePort = null, customPortFile = null) {
  if (overridePort && Number.isInteger(Number(overridePort)) && Number(overridePort) > 0) {
    return Number(overridePort);
  }
  if (process.env.AG_CDP_PORT) {
    const p = parseInt(process.env.AG_CDP_PORT, 10);
    if (Number.isInteger(p) && p > 0 && p <= 65535) return p;
  }
  const files = customPortFile ? [customPortFile] : resolvePortFileCandidates();
  for (const file of files) {
    const key = path.resolve(file);
    try {
      let st;
      try {
        st = fs.lstatSync(file);
      } catch {
        _portFileCache.delete(key);
        continue;
      }
      if (st.isSymbolicLink() || !st.isFile()) {
        _portFileCache.delete(key);
        continue;
      }
      const sig = `${st.mtimeMs}:${st.size}:${st.ctimeMs}`;
      const cached = _portFileCache.get(key);
      if (cached && cached.sig === sig) {
        if (cached.port) return cached.port;
        continue;
      }
      if (st.size > 2048) {
        _setBoundedFileCache(_portFileCache, key, { sig, port: null });
        continue;
      }
      const text = fs.readFileSync(file, 'utf8');
      if (text.length > 2048) {
        _setBoundedFileCache(_portFileCache, key, { sig, port: null });
        continue;
      }
      const port = parseInt(text.split(/\r?\n/)[0].trim(), 10);
      const validPort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
      _setBoundedFileCache(_portFileCache, key, { sig, port: validPort });
      if (validPort) return validPort;
    } catch {
      _portFileCache.delete(key);
    }
  }
  return null;
}

export function isEligibleTarget(target) {
  return cdpTransport.isEligibleTarget(target);
}

export function isPluginEnabledInHostConfig(customConfigPath = null) {
  const cfgPath = customConfigPath || path.join(os.homedir(), '.gemini', 'config', 'config.json');
  const key = path.resolve(cfgPath);
  try {
    let st;
    try {
      st = fs.lstatSync(cfgPath);
    } catch {
      _hostCfgEnabledCache.delete(key);
      return true;
    }
    if (st.isSymbolicLink() || !st.isFile()) {
      _hostCfgEnabledCache.delete(key);
      return true;
    }
    const sig = `${st.mtimeMs}:${st.size}:${st.ctimeMs}`;
    const cached = _hostCfgEnabledCache.get(key);
    if (cached && cached.sig === sig) {
      return cached.enabled;
    }
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, ''));
    const enabled = raw?.plugins?.['agy-lite-plugins']?.enabled !== false;
    _setBoundedFileCache(_hostCfgEnabledCache, key, { sig, enabled });
    return enabled;
  } catch {
    _hostCfgEnabledCache.delete(key);
    return true;
  }
}
