// Atomic file writes, symlink guards, and JSON eval serialization helpers
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const fsSafe = require('./fs-safe.cjs');

function serializeJsonForEval(val) {
  return fsSafe.serializeJsonForEval(val);
}

function formatJsonArgForEval(val) {
  const safeJson = serializeJsonForEval(val);
  return safeJson.length > 4096 ? `JSON.parse(${serializeJsonForEval(safeJson)})` : safeJson;
}

function matchesDarwinSystemRootTarget(curPath, linkTarget) {
  return (
    (curPath === '/var' && (linkTarget === 'private/var' || linkTarget === '/private/var')) ||
    (curPath === '/tmp' && (linkTarget === 'private/tmp' || linkTarget === '/private/tmp'))
  );
}

function isDarwinSystemRootSymlink(curPath, { platform = process.platform, fsImpl = fs } = {}) {
  if (platform !== 'darwin' || (curPath !== '/var' && curPath !== '/tmp')) return false;
  try {
    return matchesDarwinSystemRootTarget(curPath, fsImpl.readlinkSync(curPath));
  } catch {
    return false;
  }
}

function assertNotSymlinkSync(targetPath, label = 'path') {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symbolic link ${label}: ${targetPath}`);
    }
    return st;
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

function writeFileAtomicSync(targetPath, content, { mode = 0o600 } = {}) {
  return fsSafe.writeFileAtomicNoSymlinkSync(targetPath, content, {
    mkdir: true,
    mode,
    checkExistingRegular: false,
  });
}

async function assertNotSymlinkAsync(targetPath, label = 'path') {
  try {
    const st = await fs.promises.lstat(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing symbolic link ${label}: ${targetPath}`);
    }
    return st;
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

async function writeFileAtomicAsync(targetPath, content, { mode = 0o600, shouldAbort = null } = {}) {
  const aborted = () => typeof shouldAbort === 'function' && Boolean(shouldAbort());
  if (aborted()) return false;
  const resolvedTarget = path.resolve(targetPath);
  const dir = path.dirname(resolvedTarget);
  const dirStat = await assertNotSymlinkAsync(dir, 'target directory');
  if (dirStat && !dirStat.isDirectory()) {
    throw new Error(`Target parent is not a directory: ${dir}`);
  }
  await assertNotSymlinkAsync(resolvedTarget, 'target file');
  if (aborted()) return false;

  const base = path.basename(resolvedTarget);
  const tmpName = `.${base}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  let fh = null;
  try {
    fh = await fs.promises.open(tmpPath, 'wx', mode);
    if (aborted()) {
      await fh.close();
      fh = null;
      try { await fs.promises.unlink(tmpPath); } catch {}
      return false;
    }
    await fh.writeFile(content, 'utf8');
    if (aborted()) {
      await fh.close();
      fh = null;
      try { await fs.promises.unlink(tmpPath); } catch {}
      return false;
    }
    try { await fh.sync(); } catch {}
    await fh.close();
    fh = null;
    try { await fs.promises.chmod(tmpPath, mode); } catch {}
  } catch (err) {
    if (fh !== null) {
      try { await fh.close(); } catch {}
    }
    try { await fs.promises.unlink(tmpPath); } catch {}
    throw err;
  }

  try {
    await assertNotSymlinkAsync(dir, 'target directory');
    await assertNotSymlinkAsync(resolvedTarget, 'target file');
    if (aborted()) {
      try { await fs.promises.unlink(tmpPath); } catch {}
      return false;
    }
    let renamed = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (aborted()) {
        try { await fs.promises.unlink(tmpPath); } catch {}
        return false;
      }
      try {
        await fs.promises.rename(tmpPath, resolvedTarget);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (process.platform !== 'win32' || !['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(err?.code)) {
          throw err;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, attempt === 0 ? 15 : 40));
        }
      }
    }
    if (!renamed) throw lastErr;
    await assertNotSymlinkAsync(resolvedTarget, 'target file');
    try { await fs.promises.chmod(resolvedTarget, mode); } catch {}
    return true;
  } catch (err) {
    try { await fs.promises.unlink(tmpPath); } catch {}
    throw err;
  }
}

function isPathWithinRoot(rootPath, candidatePath, allowEqual = false) {
  const rel = path.relative(rootPath, candidatePath);
  if (rel === '') return allowEqual;
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

function hasSymlinkSegment(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return true;
  const parts = rel.split(path.sep).filter(Boolean);
  let cur = rootDir;
  for (const part of parts) {
    cur = path.join(cur, part);
    try {
      const st = fs.lstatSync(cur);
      if (st.isSymbolicLink()) {
        if (isDarwinSystemRootSymlink(cur) || fsSafe.isTrustedWindowsGeminiRootJunction(cur)) continue;
        return true;
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') break;
      return true;
    }
  }
  return false;
}

module.exports = {
  serializeJsonForEval,
  formatJsonArgForEval,
  matchesDarwinSystemRootTarget,
  isDarwinSystemRootSymlink,
  assertNotSymlinkSync,
  writeFileAtomicSync,
  assertNotSymlinkAsync,
  writeFileAtomicAsync,
  isPathWithinRoot,
  hasSymlinkSegment,
};
