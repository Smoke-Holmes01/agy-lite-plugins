import crypto from 'node:crypto';

function pickWindowSig(w) {
  if (!w || typeof w !== 'object') return null;
  return [
    Boolean(w.available),
    w.remaining ?? null,
    w.amount ?? null,
    w.resetAt ?? null,
    Boolean(w.expired),
    Boolean(w.disabled),
  ];
}

function pickGroupsSig(groups) {
  if (!Array.isArray(groups) || groups.length === 0) return [];
  return groups.map((g) => [
    g?.id ?? '',
    g?.name ?? '',
    pickWindowSig(g?.windows?.['5h']),
    pickWindowSig(g?.windows?.weekly),
  ]);
}

function pickSpeedSig(speed) {
  if (!speed || typeof speed !== 'object') return null;
  const ctx = speed.context && typeof speed.context === 'object' ? speed.context : null;
  const cache = speed.cache && typeof speed.cache === 'object' ? speed.cache : null;
  const tk = speed.tokens && typeof speed.tokens === 'object' ? speed.tokens : null;
  const tu = speed.taskUsage && typeof speed.taskUsage === 'object' ? speed.taskUsage : null;
  const ts = speed.transcriptStats && typeof speed.transcriptStats === 'object' ? speed.transcriptStats : null;
  return {
    cid: speed.conversationId ?? '',
    st: speed.steps ?? null,
    req: speed.requests ?? null,
    m: speed.model ?? '',
    rm: speed.routedModel ?? '',
    sm: speed.selectedModel ?? '',
    mm: Boolean(speed.routeMismatch),
    tps: speed.latestTps ?? speed.tps ?? null,
    ttft: speed.latestTtftSeconds ?? speed.ttftSeconds ?? null,
    cAvg: speed.avgCacheRate ?? cache?.hitRate ?? null,
    cLat: speed.latestCacheRate ?? cache?.latestHitRate ?? null,
    cBrk: cache?.latestBreak ?? false,
    tok: tk ? [tk.inputTokens ?? null, tk.outputTokens ?? null, tk.cachedTokens ?? null, tk.totalTokens ?? null] : null,
    ctx: ctx ? [ctx.usedTokens ?? null, ctx.maxTokens ?? null, ctx.usedFraction ?? null, Boolean(ctx.compacted)] : null,
    tu: tu ? [tu.subagents ?? 0, tu.loadedSubagents ?? 0, tu.ownTokens ?? null, tu.subagentTokens ?? null, tu.tokens?.totalTokens ?? null] : null,
    ts: ts ? [ts.status ?? '', ts.systemTokens ?? 0, ts.userTokens ?? 0, ts.assistantTokens ?? 0, ts.toolTokens ?? 0] : null,
  };
}

function pickConversationsSig(conversations, includeConversations) {
  if (!includeConversations) return 0;
  if (!Array.isArray(conversations) || conversations.length === 0) return [];
  return conversations.map((c) => [
    c?.id ?? '',
    c?.modifiedAt ?? c?.lastModifiedTime ?? '',
    c?.stepCount ?? null,
    c?.status ?? '',
    c?.title ?? '',
  ]);
}

export function computeMetricsSnapshotSig(snap, { includeConversations = true } = {}) {
  if (!snap || typeof snap !== 'object') return '';
  const col = snap.collection && typeof snap.collection === 'object' ? snap.collection : null;
  const core = {
    c: snap.connection ?? '',
    tr: snap.transport ?? '',
    e: snap.error ?? null,
    se: snap.sessionError ?? null,
    pe: snap.persistenceError ?? null,
    ...(snap.quotaContext ? { quotaContext: snap.quotaContext } : {}),
    qAt: snap.quotaUpdatedAt ?? null,
    col: col ? [col.state ?? '', col.freshness ?? '', col.kind ?? '', col.lastSuccessAt ?? ''] : null,
    g: pickGroupsSig(snap.groups),
    s: pickSpeedSig(snap.speed),
    cv: pickConversationsSig(snap.conversations, includeConversations),
  };
  return crypto.createHash('sha256').update(JSON.stringify(core)).digest('hex').slice(0, 16);
}

function sameQuotaContext(a, b) {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameQuotaContext(v, b[i]));
  }
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameQuotaContext(a[k], b[k]));
}

export function buildMetricsBindingReply(result, input = null) {
  const safeInput = input && typeof input === 'object' ? input : {};
  const includeConversations = safeInput.includeConversations !== false;
  let out = result;
  if (
    !includeConversations &&
    out &&
    typeof out === 'object' &&
    Array.isArray(out.conversations) &&
    out.conversations.length > 0
  ) {
    out = { ...out, conversations: [] };
  }
  if (!out || typeof out !== 'object' || safeInput.includeUsage === true) {
    return out;
  }
  const hasDeltaReq =
    typeof safeInput.lastSig === 'string' || typeof safeInput.ifModifiedSince === 'string';
  if (!hasDeltaReq) {
    return out;
  }
  const reqSig = (
    typeof safeInput.lastSig === 'string'
      ? safeInput.lastSig
      : typeof safeInput.ifModifiedSince === 'string'
        ? safeInput.ifModifiedSince
        : ''
  ).trim();
  const sig = computeMetricsSnapshotSig(out, { includeConversations });
  if (!sig) return out;
  const bypassDelta = Boolean(safeInput.force || safeInput.freshContext || safeInput.quotaRefresh);
  if (reqSig && !bypassDelta && reqSig === sig && sameQuotaContext(safeInput.quotaContext, out.quotaContext)) {
    return {
      unchanged: true,
      ...(out.quotaContext ? { quotaContext: out.quotaContext } : {}),
      sig,
      ...(typeof out.transport === 'string' && out.transport ? { transport: out.transport } : {}),
    };
  }
  return { ...out, sig };
}
