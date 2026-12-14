import {
  SETTING_BINDING,
  PARTITIONS_BINDING,
  METRICS_BINDING,
  SETTING_MAX_PAYLOAD_BYTES,
  METRICS_MAX_PAYLOAD_BYTES,
} from './constants.mjs';
import { formatJsonArgForEval } from './fs-atomic.mjs';
import { sanitizeSecretText } from './redact.mjs';
import { buildMetricsBindingReply } from './metrics-delta.mjs';
import { handleProjectPartitionsBinding } from './project-partitions-rpc.mjs';

const VALID_STRING_REQ_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

export function normalizeReqId(rawId) {
  if (typeof rawId === 'number' && Number.isSafeInteger(rawId)) return rawId;
  if (typeof rawId === 'string' && VALID_STRING_REQ_ID_RE.test(rawId)) return rawId;
  return null;
}

export function isTrustedHostContext(
  entry,
  executionContextId,
  expectedDocGen = null,
  { expectedContext = null, stopped = false } = {}
) {
  if (stopped || !entry || entry.session?.closed) return false;
  if (expectedDocGen !== null && entry.sidebarDocument !== expectedDocGen) return false;
  if (typeof executionContextId !== 'number' || !entry.mainFrameId) return false;
  const ctxMeta =
    entry.contextFrames instanceof Map ? entry.contextFrames.get(executionContextId) : expectedContext;
  if (!ctxMeta) return false;
  if (ctxMeta.frameId !== entry.mainFrameId) return false;
  if (ctxMeta.isDefault !== true) return false;
  if (ctxMeta.type && ctxMeta.type !== 'default') return false;
  return true;
}

export function resolveTrustedBroadcastContextId(entry) {
  if (!entry || entry.session?.closed || !entry.mainFrameId) return { ok: false, contextId: undefined };
  if (!(entry.contextFrames instanceof Map) || entry.contextFrames.size === 0) {
    return { ok: false, contextId: undefined };
  }
  for (const [ctxId, meta] of entry.contextFrames.entries()) {
    if (
      meta &&
      meta.frameId === entry.mainFrameId &&
      meta.isDefault === true &&
      (!meta.type || meta.type === 'default')
    ) {
      return { ok: true, contextId: ctxId };
    }
  }
  return { ok: false, contextId: undefined };
}

export async function sendFireAndForgetEval(session, expression, contextId = undefined, timeoutMs = 4000) {
  if (!session || session.closed) return null;
  const params = {
    expression,
    returnByValue: true,
    awaitPromise: false,
  };
  if (typeof contextId === 'number') params.contextId = contextId;
  try {
    return await session.send('Runtime.evaluate', params, timeoutMs);
  } catch {
    return null;
  }
}

async function resolveFrontendCallback(entry, fnName, reqId, result, error, executionContextId) {
  if (!entry?.session || entry.session.closed || reqId === null) return;
  const idExpr = formatJsonArgForEval(reqId);
  const resExpr = formatJsonArgForEval(result ?? null);
  const errExpr = error ? formatJsonArgForEval(sanitizeSecretText(String(error))) : 'null';
  const expr = `(() => { try { const fn = window[${formatJsonArgForEval(fnName)}]; if (typeof fn === 'function') fn(${idExpr}, ${resExpr}, ${errExpr}); } catch {} })()`;
  await sendFireAndForgetEval(entry.session, expr, executionContextId, 3000);
}

async function handleSettingBinding(rpc, entry, payload, executionContextId) {
  if (
    typeof payload !== 'string' ||
    payload.length > SETTING_MAX_PAYLOAD_BYTES ||
    Buffer.byteLength(payload, 'utf8') > SETTING_MAX_PAYLOAD_BYTES
  ) {
    return { ok: false, error: 'setting_payload_invalid' };
  }

  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'invalid_payload' };
  }

  const reqId = normalizeReqId(parsed.id);
  const action = typeof parsed.action === 'string' ? parsed.action.trim() : 'get';
  const cdp = rpc.getCdp();

  let out;
  let errMsg = null;
  try {
    if (action === 'get') {
      const config = typeof cdp?.readConfig === 'function' ? cdp.readConfig() : {};
      out = { ok: true, config };
    } else if (action === 'patch') {
      const patch = parsed.patch && typeof parsed.patch === 'object' && !Array.isArray(parsed.patch)
        ? parsed.patch
        : (parsed.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input) ? parsed.input : null);
      if (!patch) {
        out = { ok: false, error: 'invalid_patch' };
        errMsg = out.error;
      } else if (typeof cdp?.patchConfig !== 'function') {
        out = { ok: false, error: 'config_store_unavailable' };
        errMsg = out.error;
      } else {
        const nextConfig = cdp.patchConfig(patch);
        out = { ok: true, config: nextConfig };
        if (typeof rpc.onConfigChanged === 'function') {
          await Promise.resolve(rpc.onConfigChanged(nextConfig, entry));
        }
      }
    } else {
      out = { ok: false, error: `Unknown setting action: ${action || 'empty'}` };
      errMsg = out.error;
    }
  } catch (err) {
    errMsg = sanitizeSecretText(err?.message || err);
    out = { ok: false, error: errMsg };
  }

  if (reqId !== null) {
    await resolveFrontendCallback(entry, '__agLiteSettingResolve', reqId, out, errMsg, executionContextId);
  }
  return out;
}

async function handleMetricsBinding(rpc, entry, payload, executionContextId) {
  if (
    typeof payload !== 'string' ||
    payload.length > METRICS_MAX_PAYLOAD_BYTES ||
    Buffer.byteLength(payload, 'utf8') > METRICS_MAX_PAYLOAD_BYTES
  ) {
    return { ok: false, error: 'metrics_payload_invalid' };
  }

  let parsed;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'invalid_payload' };
  }

  const reqId = normalizeReqId(parsed.id);
  const input = parsed.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input)
    ? parsed.input
    : parsed;
  const action = typeof input.action === 'string' ? input.action.trim() : 'snapshot';

  if (action !== 'snapshot') {
    const errRes = { ok: false, error: `Unknown metrics action: ${action}` };
    if (reqId !== null) {
      await resolveFrontendCallback(entry, '__agLiteMetricsResolve', reqId, errRes, errRes.error, executionContextId);
    }
    return errRes;
  }

  const tel = rpc.telemetrySubsystem;
  const docGen = entry.sidebarDocument;
  let result;
  if (!tel) {
    result = { connection: 'offline', error: 'telemetry_unavailable', speed: null, groups: [] };
  } else if (!tel._customMetricsProvider && tel.isDisabled()) {
    tel.releaseIdle(true);
    result = { connection: 'disabled', speed: null, groups: [] };
  } else {
    tel.beginActivity();
    try {
      const collector = await tel.ensureMetricsCollector(entry);
      result = await collector(input);
    } catch (err) {
      result = {
        connection: 'offline',
        error: sanitizeSecretText(err?.message || 'Metrics unavailable'),
        speed: null,
        groups: [],
      };
    } finally {
      tel.endActivity();
      if (!tel._customMetricsProvider && tel.isDisabled() && tel._telemetryInFlight === 0) {
        tel.releaseIdle(true);
      }
    }
  }

  if (entry.session?.closed || entry.sidebarDocument !== docGen) return null;
  const reply = buildMetricsBindingReply(result, input);
  if (reqId !== null) {
    await resolveFrontendCallback(entry, '__agLiteMetricsResolve', reqId, reply, null, executionContextId);
  }
  return reply;
}

const PARTITIONS_HELPERS = Object.freeze({
  isTrustedHostContext,
  resolveTrustedBroadcastContextId,
  sendFireAndForgetEval,
});

export class RpcDispatcher {
  constructor({
    getCdp = () => null,
    sessionRegistry = null,
    telemetrySubsystem = null,
    onConfigChanged = null,
    isStopped = () => false,
  } = {}) {
    this._getCdp = typeof getCdp === 'function' ? getCdp : () => getCdp;
    this.sessionRegistry = sessionRegistry;
    this.telemetrySubsystem = telemetrySubsystem;
    this.onConfigChanged = typeof onConfigChanged === 'function' ? onConfigChanged : null;
    this.isStopped = typeof isStopped === 'function' ? isStopped : () => false;
  }

  getCdp() {
    return this._getCdp();
  }

  async handleBindingCall(entry, { name, payload, executionContextId } = {}) {
    if (!entry || !name || this.isStopped()) return { ok: false, error: 'daemon_stopped' };

    if (!isTrustedHostContext(entry, executionContextId)) {
      if (!entry.mainFrameId && !entry.session?.closed && this.sessionRegistry?.ensureMainFrameId) {
        const meta = typeof executionContextId === 'number' ? entry.contextFrames?.get?.(executionContextId) : null;
        if (!meta || (meta.isDefault === true && (!meta.type || meta.type === 'default'))) {
          await this.sessionRegistry.ensureMainFrameId(entry, 2500);
        }
      }
      if (!isTrustedHostContext(entry, executionContextId)) {
        return { ok: false, error: 'untrusted_context' };
      }
    }

    if (name === SETTING_BINDING) {
      return handleSettingBinding(this, entry, payload, executionContextId);
    }
    if (name === PARTITIONS_BINDING) {
      return handleProjectPartitionsBinding(this, entry, payload, executionContextId, PARTITIONS_HELPERS);
    }
    if (name === METRICS_BINDING) {
      return handleMetricsBinding(this, entry, payload, executionContextId);
    }
    return { ok: false, error: `Unknown binding: ${String(name)}` };
  }
}
