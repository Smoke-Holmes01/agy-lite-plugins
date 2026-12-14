import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const INSTALLER = path.join(REPO_ROOT, 'tools', 'install-plugin.cjs');

test('install-plugin.cjs installs, checks status, keeps data on --keep-data, and uninstalls cleanly in isolated tmpDir', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-lite-inst-'));
  const targetDir = path.join(tmpBase, 'plugins', 'agy-lite-plugins');
  const fakeHostConfig = path.join(tmpBase, 'config.json');

  try {
    const installOut = execFileSync(
      process.execPath,
      [
        INSTALLER,
        '--install',
        '--target', targetDir,
        '--config-file', fakeHostConfig,
        '--no-daemon',
        '--no-shortcuts',
        '--json',
      ],
      { encoding: 'utf8' }
    );
    const installed = JSON.parse(installOut);
    assert.equal(installed.ok, true);
    assert.equal(installed.action, 'install');
    assert.equal(installed.hostRegistered, true);
    assert.equal(fs.existsSync(path.join(targetDir, 'plugin.json')), true);
    assert.equal(fs.existsSync(path.join(targetDir, 'config.json')), true);

    const hostReg = JSON.parse(fs.readFileSync(fakeHostConfig, 'utf8'));
    assert.equal(hostReg.plugins['agy-lite-plugins'].enabled, true);

    const statusOut = execFileSync(
      process.execPath,
      [INSTALLER, '--status', '--target', targetDir, '--json'],
      { encoding: 'utf8' }
    );
    const st = JSON.parse(statusOut);
    assert.equal(st.installed, true);
    assert.equal(st.hasConfig, true);

    // Simulate user partition data and uninstall with --keep-data
    fs.writeFileSync(path.join(targetDir, 'project-partitions.json'), '{"version":1,"partitions":[]}\n', 'utf8');
    const keepOut = execFileSync(
      process.execPath,
      [
        INSTALLER,
        '--uninstall',
        '--target', targetDir,
        '--config-file', fakeHostConfig,
        '--keep-data',
        '--no-shortcuts',
        '--json',
      ],
      { encoding: 'utf8' }
    );
    const keepRes = JSON.parse(keepOut);
    assert.equal(keepRes.ok, true);
    assert.equal(fs.existsSync(path.join(targetDir, 'plugin.json')), false);
    assert.equal(fs.existsSync(path.join(targetDir, 'config.json')), true);
    assert.equal(fs.existsSync(path.join(targetDir, 'project-partitions.json')), true);

    // Full uninstall removes everything
    const fullOut = execFileSync(
      process.execPath,
      [
        INSTALLER,
        '--uninstall',
        '--target', targetDir,
        '--config-file', fakeHostConfig,
        '--no-shortcuts',
        '--json',
      ],
      { encoding: 'utf8' }
    );
    const fullRes = JSON.parse(fullOut);
    assert.equal(fullRes.ok, true);
    assert.equal(fs.existsSync(targetDir), false);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
