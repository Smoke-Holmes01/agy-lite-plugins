// Atomic config.json and project-partitions.json store with stat cache invalidation
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isSymlinkPathSync, writeFileAtomicNoSymlinkSync } = require('../utils/fs-safe.cjs');
const {
  DEFAULT_CONFIG,
  CONFIG_KEYS,
  PARTITIONS_MAX_BYTES,
  normalizeConfig,
  normalizePartitionsData,
} = require('./schema.cjs');

function createConfigStore({ rootDir = path.resolve(__dirname, '..', '..'), configFile = null } = {}) {
  const CONFIG_FILE = configFile ? path.resolve(configFile) : path.join(rootDir, 'config.json');
  const PARTITIONS_FILE = path.join(path.dirname(CONFIG_FILE), 'project-partitions.json');
  let _configCache = { sig: '', value: null };

  function invalidateConfigCache() {
    _configCache = { sig: '', value: null };
  }

  function readConfig() {
    try {
      if (isSymlinkPathSync(CONFIG_FILE)) {
        _configCache = { sig: '', value: null };
        return { ...DEFAULT_CONFIG };
      }
      const st = fs.statSync(CONFIG_FILE);
      if (!st.isFile()) {
        _configCache = { sig: '', value: null };
        return { ...DEFAULT_CONFIG };
      }
      const sig = `${st.mtimeMs}:${st.size}:${st.ctimeMs}`;
      if (_configCache.value && _configCache.sig === sig) {
        return { ..._configCache.value };
      }
      const diskRaw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8').replace(/^\uFEFF/, ''));
      const merged = normalizeConfig({ ...DEFAULT_CONFIG, ...(diskRaw && typeof diskRaw === 'object' ? diskRaw : {}) });
      _configCache = { sig, value: merged };
      return { ...merged };
    } catch {
      _configCache = { sig: '', value: null };
      return { ...DEFAULT_CONFIG };
    }
  }

  function writeConfig(nextConfig) {
    const normalized = normalizeConfig(nextConfig);
    const resolved = path.resolve(CONFIG_FILE);
    const dir = path.dirname(resolved);
    if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link config path: ${resolved}`);
    }
    const content = JSON.stringify(normalized, null, 2) + '\n';
    writeFileAtomicNoSymlinkSync(resolved, content, {
      mkdir: true,
      mode: 0o600,
      fsync: false,
      checkExistingRegular: false,
    });
    invalidateConfigCache();
    return { ...normalized };
  }

  function patchConfig(patch) {
    const current = readConfig();
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return current;
    }
    const next = { ...current };
    for (const k of CONFIG_KEYS) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) {
        next[k] = patch[k];
      }
    }
    return writeConfig(next);
  }

  function ensureConfigExists() {
    const resolved = path.resolve(CONFIG_FILE);
    const dir = path.dirname(resolved);
    if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link config path: ${resolved}`);
    }
    if (fs.existsSync(resolved)) {
      return { created: false, config: readConfig() };
    }
    const config = writeConfig({ ...DEFAULT_CONFIG });
    return { created: true, config };
  }

  function readPartitionsData(filePath = PARTITIONS_FILE) {
    const resolved = path.resolve(filePath);
    try {
      if (!fs.existsSync(resolved) || isSymlinkPathSync(resolved)) {
        return { exists: false, data: normalizePartitionsData(null) };
      }
      const st = fs.statSync(resolved);
      if (!st.isFile() || st.size > PARTITIONS_MAX_BYTES) {
        return { exists: false, data: normalizePartitionsData(null) };
      }
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8').replace(/^\uFEFF/, ''));
      return { exists: true, data: normalizePartitionsData(parsed) };
    } catch {
      return { exists: false, data: normalizePartitionsData(null) };
    }
  }

  function writePartitionsData(rawData, filePath = PARTITIONS_FILE) {
    const normalized = normalizePartitionsData(rawData);
    const resolved = path.resolve(filePath);
    const dir = path.dirname(resolved);
    if (isSymlinkPathSync(dir) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symbolic link partitions path: ${resolved}`);
    }
    const content = JSON.stringify(normalized, null, 2) + '\n';
    if (Buffer.byteLength(content, 'utf8') > PARTITIONS_MAX_BYTES) {
      throw new Error(`Partitions payload exceeds ${PARTITIONS_MAX_BYTES} bytes`);
    }
    writeFileAtomicNoSymlinkSync(resolved, content, {
      mkdir: true,
      mode: 0o600,
      fsync: false,
      checkExistingRegular: false,
      maxBytes: PARTITIONS_MAX_BYTES,
    });
    return normalized;
  }

  return {
    CONFIG_FILE,
    PARTITIONS_FILE,
    readConfig,
    writeConfig,
    patchConfig,
    ensureConfigExists,
    invalidateConfigCache,
    normalizePartitionsData,
    readPartitionsData,
    writePartitionsData,
  };
}

module.exports = {
  createConfigStore,
};
