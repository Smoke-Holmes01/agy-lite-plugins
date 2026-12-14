'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeConfig } = require('../config/schema.cjs');
const { sha256Text, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');

const SRC_ROOT = path.resolve(__dirname, '..');

const MODULE_SPECS = Object.freeze([
  Object.freeze({
    id: 'settings',
    configKey: null, // always enabled
    files: Object.freeze(['modules/common/host-theme.js', 'modules/settings/settings-popover.js']),
    mountCode: 'globalThis.__agLiteSettings?.sync?.(bootCfg);',
    removeCode: [
      'try { globalThis.__agLiteSettings?.destroy?.(); } catch {}',
      'try { delete globalThis.__agLiteSettings; } catch {}',
      'try { delete globalThis.__agLiteCodeHash_settings; } catch {}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'partitions',
    configKey: 'projectPartitions',
    files: Object.freeze([
      'modules/common/host-theme.js',
      'modules/partitions/partitions-ui.js',
      'modules/partitions/partitions-host.js',
      'modules/partitions/partitions-client.js',
    ]),
    mountCode: [
      "if (globalThis.__agLitePartitions && globalThis.__agLitePartitions.getStatus?.().status !== 'destroyed') {",
      '  globalThis.__agLitePartitions.sync?.(bootCfg);',
      '} else {',
      '  globalThis.__agLitePartitionsFactory?.mountProjectPartitions?.({ config: bootCfg });',
      '}',
    ].join('\n'),
    removeCode: [
      'try { globalThis.__agLitePartitions?.destroy?.(); } catch {}',
      'try { delete globalThis.__agLitePartitions; } catch {}',
      'try { delete globalThis.__agLitePartitionsFactory; } catch {}',
      'try { delete globalThis.__agLiteCodeHash_partitions; } catch {}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'archived',
    configKey: 'archivedConversations',
    files: Object.freeze([
      'modules/common/host-theme.js',
      'modules/archived/archived-ui.js',
      'modules/archived/archived-host.js',
      'modules/archived/archived-client.js',
    ]),
    mountCode: [
      "if (globalThis.__agLiteArchived && globalThis.__agLiteArchived.getStatus?.().status !== 'destroyed') {",
      '  globalThis.__agLiteArchived.sync?.(bootCfg);',
      '} else {',
      '  globalThis.__agLiteArchivedFactory?.mountArchivedConversations?.({ config: bootCfg });',
      '}',
    ].join('\n'),
    removeCode: [
      'try { globalThis.__agLiteArchived?.destroy?.(); } catch {}',
      'try { delete globalThis.__agLiteArchived; } catch {}',
      'try { delete globalThis.__agLiteArchivedActive; } catch {}',
      'try { delete globalThis.__agLiteArchivedFactory; } catch {}',
      'try { delete globalThis.__agLiteCodeHash_archived; } catch {}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'telemetry',
    configKey: 'telemetry',
    files: Object.freeze([
      'modules/common/host-theme.js',
      'modules/telemetry/capsule-skin.js',
      'modules/telemetry/side-question-cid.js',
      'modules/telemetry/telemetry-speed-card.js',
      'modules/telemetry/telemetry-popover-layout.js',
      'modules/telemetry/popover-bridge.js',
      'modules/telemetry/inline-bar.js',
    ]),
    mountCode: 'globalThis.__agLiteTelemetry?.sync?.(bootCfg);',
    removeCode: [
      'try { globalThis.__agLiteTelemetry?.destroy?.(); } catch {}',
      'try { globalThis.__agLiteTelemetryBridge?.unmountPopoverBridge?.(document); } catch {}',
      'try { delete globalThis.__agLiteTelemetry; } catch {}',
      'try { delete globalThis.__agLiteTelemetryBridge; } catch {}',
      'try { delete globalThis.__agLiteTelemetryLayout; } catch {}',
      'try { delete globalThis.__agLiteTelemetrySpeed; } catch {}',
      'try { delete globalThis.__agLiteTelemetrySkin; } catch {}',
      'try { delete globalThis.__agLiteSideQuestionCid; } catch {}',
      'try { delete globalThis.__agLiteCodeHash_telemetry; } catch {}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'effortSlider',
    configKey: 'effortSlider',
    files: Object.freeze([
      'modules/common/host-theme.js',
      'modules/effort-slider/model-sync-helper.js',
      'modules/effort-slider/effort-slider-core.js',
      'modules/effort-slider/slider-controller.js',
    ]),
    mountCode: 'globalThis.__agLiteEffortSlider?.sync?.(bootCfg);',
    removeCode: [
      'try { globalThis.__agLiteEffortSlider?.destroy?.(); } catch {}',
      'try { delete globalThis.__agLiteEffortSlider; } catch {}',
      'try { delete globalThis.__agLiteEffortSliderCore; } catch {}',
      'try { delete globalThis.__agLiteModelSync; } catch {}',
      'try { delete globalThis.__agLiteCodeHash_effortSlider; } catch {}',
    ].join('\n'),
  }),
]);

const SPEC_MAP = new Map(MODULE_SPECS.map((s) => [s.id, s]));

function isModuleEnabled(spec, cfg) {
  if (!spec.configKey) return true;
  return cfg[spec.configKey] !== false;
}

function readModuleBundleSource(spec) {
  const chunks = [];
  for (const rel of spec.files) {
    const abs = path.join(SRC_ROOT, rel);
    chunks.push(`// --- ${rel} ---\n${fs.readFileSync(abs, 'utf8')}`);
  }
  return chunks.join('\n\n');
}

function getModuleCodeHash(id) {
  const spec = SPEC_MAP.get(id);
  if (!spec) throw new Error(`Unknown module spec: ${id}`);
  return sha256Text(readModuleBundleSource(spec)).slice(0, 16);
}

function buildModuleExpression(id, rawConfig = {}) {
  const spec = SPEC_MAP.get(id);
  if (!spec) throw new Error(`Unknown module spec: ${id}`);
  const cfg = normalizeConfig(rawConfig);
  if (!isModuleEnabled(spec, cfg)) return '';

  const bundleSource = readModuleBundleSource(spec);
  const codeHash = sha256Text(bundleSource).slice(0, 16);
  const cfgJson = serializeJsonForEval(cfg);
  const hashJson = serializeJsonForEval(codeHash);
  const hashKeyJson = serializeJsonForEval(`__agLiteCodeHash_${spec.id}`);

  return `(function () {\n${CHANNEL_MAIN_FRAME_HOST_GUARD}\nif (globalThis[${hashKeyJson}] && globalThis[${hashKeyJson}] !== ${hashJson}) {\n${spec.removeCode}\n}\nconst bootCfg = ${cfgJson};\nglobalThis.__agLiteConfig = bootCfg;\n${bundleSource}\nglobalThis[${hashKeyJson}] = ${hashJson};\n${spec.mountCode}\nreturn { injected: true, module: ${serializeJsonForEval(spec.id)}, codeHash: ${hashJson} };\n})();`;
}

function buildConfigSyncExpression(rawConfig = {}) {
  const cfg = normalizeConfig(rawConfig);
  const cfgJson = serializeJsonForEval(cfg);
  const cfgHash = sha256Text(JSON.stringify(cfg)).slice(0, 16);
  return `(function () {\n${CHANNEL_MAIN_FRAME_HOST_GUARD}\nconst bootCfg = ${cfgJson};\nglobalThis.__agLiteConfig = bootCfg;\nglobalThis.__agLiteConfigHash = ${serializeJsonForEval(cfgHash)};\ntry { globalThis.__agLiteSettings?.sync?.(bootCfg); } catch {}\ntry { if (bootCfg.projectPartitions === false) globalThis.__agLitePartitions?.destroy?.(); else if (globalThis.__agLitePartitions && globalThis.__agLitePartitions.getStatus?.().status !== 'destroyed') globalThis.__agLitePartitions.sync?.(bootCfg); else globalThis.__agLitePartitionsFactory?.mountProjectPartitions?.({ config: bootCfg }); } catch {}\ntry { if (bootCfg.archivedConversations === false) globalThis.__agLiteArchived?.destroy?.(); else if (globalThis.__agLiteArchived && globalThis.__agLiteArchived.getStatus?.().status !== 'destroyed') globalThis.__agLiteArchived.sync?.(bootCfg); else globalThis.__agLiteArchivedFactory?.mountArchivedConversations?.({ config: bootCfg }); } catch {}\ntry { if (bootCfg.telemetry === false) globalThis.__agLiteTelemetry?.destroy?.(); else globalThis.__agLiteTelemetry?.sync?.(bootCfg); } catch {}\ntry { if (bootCfg.effortSlider === false) globalThis.__agLiteEffortSlider?.destroy?.(); else globalThis.__agLiteEffortSlider?.sync?.(bootCfg); } catch {}\nreturn { synced: true, configHash: ${serializeJsonForEval(cfgHash)} };\n})();`;
}

function buildRemoveExpression(id) {
  const spec = SPEC_MAP.get(id);
  if (!spec) throw new Error(`Unknown module spec: ${id}`);
  return `(function () {\n${CHANNEL_MAIN_FRAME_HOST_GUARD}\n${spec.removeCode}\nreturn { removed: true, module: ${serializeJsonForEval(spec.id)} };\n})();`;
}

function buildAllActiveExpressions(rawConfig = {}) {
  const cfg = normalizeConfig(rawConfig);
  const out = [];
  for (const spec of MODULE_SPECS) {
    const expression = buildModuleExpression(spec.id, cfg);
    if (expression) {
      out.push({
        id: spec.id,
        codeHash: getModuleCodeHash(spec.id),
        expression,
      });
    }
  }
  return out;
}

function buildPageProbeExpression() {
  const ids = MODULE_SPECS.map((s) => s.id);
  return `(function () {\n${CHANNEL_MAIN_FRAME_HOST_GUARD}\nconst hashes = {};\nfor (const id of ${serializeJsonForEval(ids)}) {\n  hashes[id] = globalThis['__agLiteCodeHash_' + id] || '';\n}\nreturn {\n  ok: true,\n  hashes,\n  configHash: globalThis.__agLiteConfigHash || '',\n  states: {\n    settings: globalThis.__agLiteSettings?.getStatus?.() || null,\n    partitions: globalThis.__agLitePartitions?.getStatus?.() || null,\n    archived: globalThis.__agLiteArchived?.getStatus?.() || null,\n    telemetry: globalThis.__agLiteTelemetry?.getState?.() || null,\n    effortSlider: globalThis.__agLiteEffortSlider?.getState?.() || null,\n  }\n};\n})();`;
}

function buildFullRemoveExpression() {
  const cleanBlocks = MODULE_SPECS.slice().reverse().map((s) => s.removeCode).join('\n');
  return `(function () {\n${CHANNEL_MAIN_FRAME_HOST_GUARD}\n${cleanBlocks}\ntry { delete globalThis.__agLiteConfig; } catch {}\ntry { delete globalThis.__agLiteConfigHash; } catch {}\ntry { delete globalThis.__agLiteTheme; } catch {}\ntry { document?.documentElement?.removeAttribute?.('data-ag-lite-theme'); } catch {}\ntry { document?.documentElement?.removeAttribute?.('data-ag-lite-lang'); } catch {}\nreturn { removedAll: true };\n})();`;
}

module.exports = {
  MODULE_SPECS,
  SPEC_MAP,
  isModuleEnabled,
  readModuleBundleSource,
  getModuleCodeHash,
  buildModuleExpression,
  buildConfigSyncExpression,
  buildRemoveExpression,
  buildAllActiveExpressions,
  buildPageProbeExpression,
  buildFullRemoveExpression,
};
