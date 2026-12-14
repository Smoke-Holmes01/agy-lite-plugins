import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const schema = require('../src/config/schema.cjs');
const storeMod = require('../src/config/store.cjs');

test('config schema normalizes defaults, booleans, languages, metrics, and motion', () => {
  const def = schema.normalizeConfig({});
  assert.equal(def.language, 'auto');
  assert.equal(def.projectPartitions, true);
  assert.equal(def.archivedConversations, true);
  assert.equal(def.telemetry, true);
  assert.equal(def.telemetryQuotaMode, 'compact');
  assert.equal(def.effortSlider, true);
  assert.equal(def.effortMemory, true);
  assert.equal(def.effortMotion, 'fast');

  const custom = schema.normalizeConfig({
    language: 'zh_Hans_CN',
    projectPartitions: 'off',
    archivedConversations: 0,
    telemetry: 'true',
    telemetryQuotaMode: 'both',
    telemetryMetrics: ['tps', 'TTFT', 'cache', 'bogus'],
    telemetryCardOrder: ['context', 'speed', 'quota', 'subagents', 'unknown'],
    effortSlider: 'false',
    effortMemory: 'off',
    effortMotion: 'full',
  });
  assert.equal(custom.language, 'zh-CN');
  assert.equal(custom.projectPartitions, false);
  assert.equal(custom.archivedConversations, false);
  assert.equal(custom.telemetry, true);
  assert.equal(custom.telemetryQuotaMode, 'both');
  assert.equal(custom.telemetryMetrics, 'tps,ttft,cache');
  assert.equal(custom.telemetryCardOrder, 'context,speed,quota,subagents');
  assert.equal(custom.effortSlider, false);
  assert.equal(custom.effortMemory, false);
  assert.equal(custom.effortMotion, 'full');
});

test('config store persists atomically, patches cleanly, and caps partitions at 512KB', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-lite-cfg-'));
  try {
    const store = storeMod.createConfigStore({ rootDir: tmpDir });
    const first = store.ensureConfigExists();
    assert.equal(first.created, true);
    assert.equal(first.config.telemetryQuotaMode, 'compact');

    const second = store.ensureConfigExists();
    assert.equal(second.created, false);

    const patched = store.patchConfig({
      language: 'en-US',
      telemetryQuotaMode: 'both',
      effortMotion: 'quick',
      unknownKeyIgnored: 'should-not-persist',
    });
    assert.equal(patched.language, 'en');
    assert.equal(patched.telemetryQuotaMode, 'both');
    assert.equal(patched.effortMotion, 'quick');
    assert.equal('unknownKeyIgnored' in patched, false);

    const diskJson = JSON.parse(fs.readFileSync(store.CONFIG_FILE, 'utf8'));
    assert.equal('unknownKeyIgnored' in diskJson, false);

    const savedParts = store.writePartitionsData({
      version: 1,
      partitions: [{ id: 'p1', name: 'Work', collapsed: false, projectIds: ['projA'] }],
      projectToPartition: { projA: 'p1' },
      expandedProjects: { projA: true },
    });
    assert.equal(savedParts.partitions.length, 1);
    assert.equal(savedParts.projectToPartition.projA, 'p1');

    const loadedParts = store.readPartitionsData();
    assert.equal(loadedParts.exists, true);
    assert.equal(loadedParts.data.partitions[0].name, 'Work');

    // Enforce normalization caps (max 100 partitions) & 512KB disk file guard
    const tooManyPartitions = Array.from({ length: 150 }, (_, i) => ({
      id: `p-${i}`,
      name: `Part ${i}`,
    }));
    const capped = store.writePartitionsData({ version: 1, partitions: tooManyPartitions });
    assert.equal(capped.partitions.length, 100);

    const oversizedFile = path.join(tmpDir, 'oversized-partitions.json');
    fs.writeFileSync(oversizedFile, '{"version":1,"pad":"' + 'x'.repeat(530 * 1024) + '"}', 'utf8');
    const rejected = store.readPartitionsData(oversizedFile);
    assert.equal(rejected.exists, false);
    assert.equal(rejected.data.partitions.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('config store refuses symlinked config paths on write', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-lite-sym-'));
  try {
    const target = path.join(tmpDir, 'real-config.json');
    const link = path.join(tmpDir, 'config.json');
    fs.writeFileSync(target, '{}', 'utf8');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(target, link, 'file');
      symlinkCreated = true;
    } catch {
      // Windows unprivileged environments may disallow file symlinks
    }
    if (symlinkCreated) {
      const store = storeMod.createConfigStore({ configFile: link });
      assert.throws(() => store.writeConfig({ language: 'en' }), /symlink|symbolic link/i);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
