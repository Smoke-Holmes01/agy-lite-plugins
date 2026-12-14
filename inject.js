#!/usr/bin/env node
'use strict';

const path = require('node:path');
const { isEligibleTarget, redactSensitiveUrl, listPages, connectSession } = require('./src/cdp/transport.cjs');
const { createConfigStore } = require('./src/config/store.cjs');
const { buildAllActiveExpressions, buildConfigSyncExpression } = require('./src/injector/module-builder.cjs');
const { PORT_FILE } = require('./src/utils/fs-safe.cjs');
const fs = require('node:fs');

function parseArgs(argv = process.argv.slice(2)) {
  let port = null;
  let rootDir = __dirname;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) port = parseInt(argv[++i], 10);
    else if (a === '--root' && argv[i + 1]) rootDir = path.resolve(argv[++i]);
    else if (a === '--json') json = true;
  }
  return { port, rootDir, json };
}

function resolvePortSync(explicitPort = null) {
  if (explicitPort && Number.isInteger(explicitPort) && explicitPort > 0) return explicitPort;
  if (process.env.AG_CDP_PORT) {
    const p = parseInt(process.env.AG_CDP_PORT, 10);
    if (Number.isInteger(p) && p > 0 && p <= 65535) return p;
  }
  try {
    const raw = fs.readFileSync(PORT_FILE, 'utf8');
    const p = parseInt(raw.split(/\r?\n/)[0].trim(), 10);
    if (Number.isInteger(p) && p > 0 && p <= 65535) return p;
  } catch {}
  return null;
}

async function runInject(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const store = createConfigStore({ rootDir: opts.rootDir });
  const { config: cfg } = store.ensureConfigExists();
  const port = resolvePortSync(opts.port);

  if (!port) {
    const res = { ok: false, reason: 'cdp_port_unavailable', port: null, injectedPages: 0 };
    if (opts.json) console.log(JSON.stringify(res, null, 2));
    else console.error('[agy-lite-plugins] No active Antigravity CDP port found.');
    return res;
  }

  const targets = await listPages(port, 4000);
  const eligible = (Array.isArray(targets) ? targets : []).filter(isEligibleTarget);
  const bundles = buildAllActiveExpressions(cfg);
  const syncExpr = buildConfigSyncExpression(cfg);
  const results = [];

  for (const target of eligible) {
    const wsUrl = target.webSocketDebuggerUrl;
    if (!wsUrl) continue;
    let session = null;
    try {
      session = await connectSession(wsUrl, 6000);
      await session.send('Runtime.enable', {}, 3000);
      const loaded = [];
      for (const item of bundles) {
        await session.evaluate(item.expression, false, 8000);
        loaded.push(item.id);
      }
      await session.evaluate(syncExpr, false, 5000);
      results.push({
        id: target.id,
        url: redactSensitiveUrl(target.url),
        modules: loaded,
        ok: true,
      });
    } catch (err) {
      results.push({
        id: target.id,
        url: redactSensitiveUrl(target.url),
        ok: false,
        error: err?.message || String(err),
      });
    } finally {
      try { session?.close?.(); } catch {}
    }
  }

  const summary = {
    ok: true,
    port,
    injectedPages: results.filter((r) => r.ok).length,
    totalEligible: eligible.length,
    results,
  };
  if (opts.json) console.log(JSON.stringify(summary, null, 2));
  else console.log(`[agy-lite-plugins] Injected ${summary.injectedPages}/${summary.totalEligible} page(s) on port ${port}.`);
  return summary;
}

if (require.main === module) {
  runInject().catch((err) => {
    console.error(`[agy-lite-plugins] inject failed: ${err?.message || err}`);
    process.exitCode = 1;
  });
}

module.exports = { runInject, parseArgs, resolvePortSync };
