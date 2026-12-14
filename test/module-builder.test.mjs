import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const builder = require('../src/injector/module-builder.cjs');

function walkFiles(dir, exts) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

test('module-builder compiles every active module and respects feature toggles', () => {
  const all = builder.buildAllActiveExpressions({
    language: 'zh-CN',
    projectPartitions: true,
    archivedConversations: true,
    telemetry: true,
    effortSlider: true,
  });
  assert.deepEqual(
    all.map((m) => m.id),
    ['settings', 'partitions', 'archived', 'telemetry', 'effortSlider']
  );

  for (const mod of all) {
    assert.ok(mod.expression.length > 100);
    assert.ok(mod.expression.includes(`__agLiteCodeHash_${mod.id}`), `Missing codeHash guard in ${mod.id}`);
    assert.doesNotThrow(() => new vm.Script(mod.expression, { filename: `${mod.id}.js` }));
  }

  assert.doesNotThrow(() => new vm.Script(builder.buildConfigSyncExpression({}), { filename: 'sync.js' }));
  assert.doesNotThrow(() => new vm.Script(builder.buildPageProbeExpression(), { filename: 'probe.js' }));
  assert.doesNotThrow(() => new vm.Script(builder.buildFullRemoveExpression(), { filename: 'remove.js' }));

  assert.equal(builder.buildModuleExpression('partitions', { projectPartitions: false }), '');
  assert.equal(builder.buildModuleExpression('archived', { archivedConversations: false }), '');
  assert.equal(builder.buildModuleExpression('telemetry', { telemetry: false }), '');
  assert.equal(builder.buildModuleExpression('effortSlider', { effortSlider: false }), '');
  assert.ok(builder.buildModuleExpression('settings', { telemetry: false }).length > 100);
});

test('static security and hygiene check across src, sidecars, tools, vendor, and CLIs', () => {
  const dirs = ['src', 'sidecars', 'tools', 'vendor'];
  const codeFiles = dirs
    .flatMap((d) => walkFiles(path.join(REPO_ROOT, d), ['.js', '.cjs', '.mjs']))
    .concat([path.join(REPO_ROOT, 'inject.js'), path.join(REPO_ROOT, 'remove.js')]);

  const forbiddenPatterns = [
    ['innerHTML', /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/],
    ['prism_slug', /obsidian-prism|__agPrism|data-ag-cs-|ANTIGRAVITY_PRISM|AG_PRISM/],
    ['legacy_heavy_ui', /vial-core|crystal-prism|orch-crystal|\bwebgl\b/i],
    ['canvas_getContext', /\.getContext\s*\(/],
    ['disallowed_cdp_domain', /['"`](?:Network|Fetch|Debugger|DOM|Input|Emulation|Overlay|Storage)\./],
    ['powershell_wmi', /\b(?:powershell(?:\.exe)?|pwsh(?:\.exe)?|Get-CimInstance|Win32_Process)\b/i],
  ];

  const violations = [];
  for (const file of codeFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    const rel = path.relative(REPO_ROOT, file);
    for (const [label, re] of forbiddenPatterns) {
      const target = label === 'powershell_wmi' ? codeOnly : src;
      if (re.test(target)) {
        violations.push(`${label} matched in ${rel}`);
      }
    }
  }
  assert.deepEqual(violations, []);

  // Telemetry frontend files must also stay free of resident rAF loops
  const telFiles = walkFiles(path.join(REPO_ROOT, 'src', 'modules', 'telemetry'), ['.js']);
  for (const tf of telFiles) {
    const src = fs.readFileSync(tf, 'utf8');
    assert.equal(/\brequestAnimationFrame\b/.test(src), false, `Unexpected rAF in ${path.basename(tf)}`);
  }
});
