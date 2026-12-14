#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { isEligibleTarget, redactSensitiveUrl, listPages, connectSession } = require('./src/cdp/transport.cjs');
const { buildFullRemoveExpression } = require('./src/injector/module-builder.cjs');
const { PORT_FILE } = require('./src/utils/fs-safe.cjs');

function parseArgs(argv = process.argv.slice(2)) {
  let port = null;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) port = parseInt(argv[++i], 10);
    else if (a === '--json') json = true;
  }
  return { port, json };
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

async function runRemove(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const port = resolvePortSync(opts.port);

  if (!port) {
    const res = { ok: false, reason: 'cdp_port_unavailable', port: null, cleanedPages: 0 };
    if (opts.json) console.log(JSON.stringify(res, null, 2));
    else console.error('[agy-lite-plugins] No active Antigravity CDP port found.');
    return res;
  }

  const targets = await listPages(port, 4000);
  const eligible = (Array.isArray(targets) ? targets : []).filter(isEligibleTarget);
  const removeExpr = buildFullRemoveExpression();
  const results = [];

  for (const target of eligible) {
    const wsUrl = target.webSocketDebuggerUrl;
    if (!wsUrl) continue;
    let session = null;
    try {
      session = await connectSession(wsUrl, 6000);
      await session.send('Runtime.enable', {}, 3000);
      await session.evaluate(removeExpr, false, 5000);
      results.push({ id: target.id, url: redactSensitiveUrl(target.url), ok: true });
    } catch (err) {
      results.push({ id: target.id, url: redactSensitiveUrl(target.url), ok: false, error: err?.message || String(err) });
    } finally {
      try { session?.close?.(); } catch {}
    }
  }

  const summary = {
    ok: true,
    port,
    cleanedPages: results.filter((r) => r.ok).length,
    totalEligible: eligible.length,
    results,
  };
  if (opts.json) console.log(JSON.stringify(summary, null, 2));
  else console.log(`[agy-lite-plugins] Cleaned ${summary.cleanedPages}/${summary.totalEligible} page(s) on port ${port}.`);
  return summary;
}

if (require.main === module) {
  runRemove().catch((err) => {
    console.error(`[agy-lite-plugins] remove failed: ${err?.message || err}`);
    process.exitCode = 1;
  });
}

module.exports = { runRemove, parseArgs, resolvePortSync };
