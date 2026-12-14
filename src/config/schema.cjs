// Minimal configuration and partitions data schema (L0)
'use strict';

const DEFAULT_CONFIG = Object.freeze({
  language: 'auto',
  projectPartitions: true,
  archivedConversations: true,
  telemetry: true,
  telemetryQuotaMode: 'compact',
  telemetryMetrics: '',
  telemetryCardOrder: '',
  effortSlider: true,
  effortMemory: true,
  effortMotion: 'fast',
});

const CONFIG_KEYS = Object.freeze(Object.keys(DEFAULT_CONFIG));
const ALLOWED_TELEMETRY_METRICS = new Set([
  'auto',
  'five',
  'week',
  'tps',
  'speed',
  'ttft',
  'cache',
  'tokens',
  'context',
]);
const ALLOWED_CARD_BLOCKS = new Set([
  'ctx',
  'perf',
  'quota',
  'context',
  'speed',
  'subagents',
]);
const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const PARTITIONS_MAX_BYTES = 512 * 1024;
const hasOwn = Object.prototype.hasOwnProperty;

function toBool(val, fallback) {
  if (typeof val === 'boolean') return val;
  if (val === 'on' || val === 'true' || val === 1 || val === '1') return true;
  if (val === 'off' || val === 'false' || val === 0 || val === '0') return false;
  return fallback;
}

function normalizeLanguage(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/_/g, '-') : '';
  if (!s || s === 'auto') return 'auto';
  if (s === 'zh-cn' || s === 'zh' || s.startsWith('zh-hans')) return 'zh-CN';
  if (s === 'en' || s.startsWith('en-')) return 'en';
  if (s.startsWith('zh')) return 'zh-CN';
  return DEFAULT_CONFIG.language;
}

function normalizeTelemetryMetrics(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const out = [];
  for (const item of list) {
    const key = String(item || '').trim().toLowerCase();
    if (ALLOWED_TELEMETRY_METRICS.has(key) && !out.includes(key)) {
      out.push(key);
    }
  }
  return out.join(',');
}

function normalizeTelemetryCardOrder(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const out = [];
  for (const item of list) {
    const key = String(item || '').trim().toLowerCase();
    if (ALLOWED_CARD_BLOCKS.has(key) && !out.includes(key)) {
      out.push(key);
    }
  }
  return out.join(',');
}

function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const quotaMode = src.telemetryQuotaMode === 'both' ? 'both' : 'compact';
  const effortMotion =
    src.effortMotion === 'quick' || src.effortMotion === 'full' || src.effortMotion === 'fast'
      ? src.effortMotion
      : DEFAULT_CONFIG.effortMotion;

  return {
    language: normalizeLanguage(src.language),
    projectPartitions: toBool(src.projectPartitions, DEFAULT_CONFIG.projectPartitions),
    archivedConversations: toBool(src.archivedConversations, DEFAULT_CONFIG.archivedConversations),
    telemetry: toBool(src.telemetry, DEFAULT_CONFIG.telemetry),
    telemetryQuotaMode: quotaMode,
    telemetryMetrics: normalizeTelemetryMetrics(src.telemetryMetrics),
    telemetryCardOrder: normalizeTelemetryCardOrder(src.telemetryCardOrder),
    effortSlider: toBool(src.effortSlider, DEFAULT_CONFIG.effortSlider),
    effortMemory: toBool(src.effortMemory, DEFAULT_CONFIG.effortMemory),
    effortMotion,
  };
}

function normalizePartitionsData(raw) {
  const emptyMap = () => Object.create(null);
  const def = {
    version: 1,
    partitions: [],
    projectToPartition: emptyMap(),
    expandedProjects: emptyMap(),
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;

  const partitions = [];
  const seenIds = new Set();
  const rawOrders = new Map();
  if (Array.isArray(raw.partitions)) {
    for (const p of raw.partitions) {
      if (partitions.length >= 100) break;
      if (!p || typeof p !== 'object') continue;
      const id = typeof p.id === 'string' ? p.id.trim().slice(0, 80) : '';
      const name = typeof p.name === 'string' ? p.name.trim().slice(0, 60) : '';
      if (!id || !name || seenIds.has(id) || FORBIDDEN_MAP_KEYS.has(id)) continue;
      seenIds.add(id);
      partitions.push({ id, name, collapsed: Boolean(p.collapsed) });
      if (Array.isArray(p.projectOrder)) rawOrders.set(id, p.projectOrder);
    }
  }

  const projectToPartition = emptyMap();
  if (raw.projectToPartition && typeof raw.projectToPartition === 'object' && !Array.isArray(raw.projectToPartition)) {
    let count = 0;
    for (const k of Object.keys(raw.projectToPartition)) {
      if (count >= 500) break;
      if (!hasOwn.call(raw.projectToPartition, k)) continue;
      const pid = typeof k === 'string' ? k.trim().slice(0, 128) : '';
      const v = raw.projectToPartition[k];
      const partId = typeof v === 'string' ? v.trim().slice(0, 80) : '';
      if (!pid || FORBIDDEN_MAP_KEYS.has(pid) || !seenIds.has(partId)) continue;
      if (!hasOwn.call(projectToPartition, pid)) count += 1;
      projectToPartition[pid] = partId;
    }
  }

  for (const part of partitions) {
    const rawOrd = rawOrders.get(part.id);
    if (!rawOrd) continue;
    const ord = [];
    for (const r of rawOrd) {
      if (ord.length >= 500) break;
      const pid = typeof r === 'string' ? r.trim().slice(0, 128) : '';
      if (!pid || FORBIDDEN_MAP_KEYS.has(pid) || projectToPartition[pid] !== part.id || ord.includes(pid)) continue;
      ord.push(pid);
    }
    if (ord.length) part.projectOrder = ord;
  }

  const expandedProjects = emptyMap();
  if (raw.expandedProjects && typeof raw.expandedProjects === 'object' && !Array.isArray(raw.expandedProjects)) {
    let count = 0;
    for (const k of Object.keys(raw.expandedProjects)) {
      if (count >= 500) break;
      if (!hasOwn.call(raw.expandedProjects, k)) continue;
      const pid = typeof k === 'string' ? k.trim().slice(0, 128) : '';
      if (!pid || FORBIDDEN_MAP_KEYS.has(pid) || !raw.expandedProjects[k]) continue;
      if (!hasOwn.call(expandedProjects, pid)) count += 1;
      expandedProjects[pid] = true;
    }
  }

  return { version: 1, partitions, projectToPartition, expandedProjects };
}

module.exports = {
  DEFAULT_CONFIG,
  CONFIG_KEYS,
  PARTITIONS_MAX_BYTES,
  normalizeLanguage,
  normalizeTelemetryMetrics,
  normalizeTelemetryCardOrder,
  normalizeConfig,
  normalizePartitionsData,
};
