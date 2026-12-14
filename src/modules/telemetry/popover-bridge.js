/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only) and ATtacK030130/antigrative-dashboard (MIT)
 */
(function initAgLiteTelemetryBridge() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteTelemetryBridge) return;

  const STORAGE_KEY = 'agLite.pulseMode.v1';
  const HOST_ID = 'ag-lite-telemetry-bar';

  const I18N = {
    'zh-CN': {
      title: '上下文与配额遥测',
      refresh: '刷新遥测',
      contextHeader: '上下文窗口',
      compacted: '已压缩',
      routeMismatch: '模型路由偏差',
      sysLabel: '系统与规则',
      msgLabel: '对话消息',
      toolLabel: '工具输出',
      compactBtn: '立即 /compact',
      compactHint: '上下文占用较高，建议执行压缩',
      noContext: '等待活跃对话上下文…',
      quotaHeader: '模型配额',
      win5h: '5 小时窗口',
      winWeekly: '周额度窗口',
      resetIn: '重置',
      resetReady: '即将重置',
      noQuota: '暂无配额信息',
      subHeader: '子代理统计',
      subOwn: '主对话',
      subAgents: '子代理',
      subTotal: '合计',
      connOffline: '后台离线或等待连接',
    },
    en: {
      title: 'Context & Quota Telemetry',
      refresh: 'Refresh telemetry',
      contextHeader: 'Context Window',
      compacted: 'Compacted',
      routeMismatch: 'Route mismatch',
      sysLabel: 'System & Rules',
      msgLabel: 'Messages',
      toolLabel: 'Tool Output',
      compactBtn: 'Run /compact',
      compactHint: 'Context usage is high — consider compacting',
      noContext: 'Waiting for active conversation context…',
      quotaHeader: 'Model Quotas',
      win5h: '5h Window',
      winWeekly: 'Weekly',
      resetIn: 'Resets in',
      resetReady: 'Resetting soon',
      noQuota: 'Quota unavailable',
      subHeader: 'Subagent Usage',
      subOwn: 'Main',
      subAgents: 'Subagents',
      subTotal: 'Total',
      connOffline: 'Daemon offline or waiting',
    },
  };

  function resolveLang(doc, langPref) {
    if (G.__agLiteTheme && typeof G.__agLiteTheme.resolveLang === 'function') {
      return G.__agLiteTheme.resolveLang(langPref, doc, G);
    }
    if (langPref === 'zh-CN' || langPref === 'en') return langPref;
    const nav = String((typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
    return nav.startsWith('zh') ? 'zh-CN' : 'en';
  }

  function detectCamp(modelName) {
    const s = String(modelName || '').toLowerCase();
    if (!s) return 'other';
    if (/claude|anthropic|sonnet|opus|haiku/.test(s)) return 'claude';
    if (/gemini|google|argon|carbon|hydrogen|orchestrator/.test(s)) return 'gemini';
    if (/gpt|openai|\bo[134]\b|codex/.test(s)) return 'openai';
    return 'other';
  }

  function computeLayerRatios(speed) {
    const ts = speed?.transcriptStats;
    const total = Number(ts?.totalTokens);
    if (ts && Number.isFinite(total) && total > 0) {
      const sys = Math.max(0, Number(ts.systemTokens) || 0);
      const msg = Math.max(0, (Number(ts.userTokens) || 0) + (Number(ts.assistantTokens) || 0));
      const tool = Math.max(0, Number(ts.toolTokens) || 0);
      const sum = sys + msg + tool;
      if (sum > 0) {
        return {
          system: sys / sum,
          messages: msg / sum,
          tools: tool / sum,
          tokens: { system: sys, messages: msg, tools: tool },
          estimated: true,
        };
      }
    }
    const tk = speed?.tokens;
    if (tk && typeof tk.inputTokens === 'number' && tk.inputTokens > 0) {
      const cached = Math.max(0, Number(tk.cachedTokens) || 0);
      const uncached = Math.max(0, Number(tk.uncachedTokens) || 0);
      const out = Math.max(0, Number(tk.outputTokens) || 0);
      const sum = cached + uncached + out;
      if (sum > 0) {
        return {
          system: cached / sum,
          messages: uncached / sum,
          tools: out / sum,
          tokens: { system: cached, messages: uncached, tools: out },
          estimated: true,
        };
      }
    }
    return null;
  }

  function fmtResetCountdown(isoStr, lang, nowMs = Date.now()) {
    if (!isoStr) return '';
    const ms = Date.parse(isoStr);
    if (!Number.isFinite(ms)) return '';
    const diff = ms - nowMs;
    const t = I18N[lang] || I18N.en;
    if (diff <= 0) return t.resetReady;
    const totalMin = Math.floor(diff / 60000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days > 0) return `${t.resetIn} ${days}d ${hours}h`;
    if (hours > 0) return `${t.resetIn} ${hours}h ${mins}m`;
    return `${t.resetIn} ${Math.max(1, mins)}m`;
  }

  function createPopoverCss() {
    return [
      ':host{all:initial;position:fixed;z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}',
      '*{box-sizing:border-box;}',
      '.ag-lite-sec-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:600;opacity:.85;}',
      '.ag-lite-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:500;background:rgba(96,165,250,0.16);color:#60a5fa;}',
      '.ag-lite-badge.warn{background:rgba(245,158,11,0.18);color:#f59e0b;}',
      '.ag-lite-badge.crit{background:rgba(239,68,68,0.18);color:#ef4444;}',
      '.ag-lite-ctx-meta{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px;font-variant-numeric:tabular-nums;}',
      '.ag-lite-ctx-sub{font-size:10.5px;opacity:.72;font-variant-numeric:tabular-nums;}',
      '.ag-lite-stack-bar{display:flex;width:100%;height:8px;border-radius:999px;overflow:hidden;background:var(--ag-lite-track,rgba(128,128,128,0.18));}',
      '.ag-lite-stack-seg{height:100%;transition:width .24s ease;}',
      '.ag-lite-legend{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:10.5px;opacity:.85;}',
      '.ag-lite-legend-item{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
      '.ag-lite-swatch{width:7px;height:7px;border-radius:2px;flex:0 0 auto;}',
      '.ag-lite-compact-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;border:1px solid rgba(245,158,11,0.35);background:rgba(245,158,11,0.1);font-size:11px;}',
      '.ag-lite-compact-btn{padding:3px 9px;border-radius:6px;border:1px solid rgba(245,158,11,0.55);background:rgba(245,158,11,0.22);color:inherit;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;}',
      '.ag-lite-compact-btn:hover{background:rgba(245,158,11,0.34);}',
      '.ag-lite-q-tabs{display:flex;flex-wrap:wrap;gap:4px;}',
      '.ag-lite-q-tab{padding:2px 8px;border-radius:999px;border:1px solid var(--ag-lite-border,rgba(128,128,128,0.22));background:transparent;color:inherit;font-size:10.5px;cursor:pointer;opacity:.78;}',
      '.ag-lite-q-tab.active{opacity:1;border-color:#60a5fa;background:rgba(96,165,250,0.16);}',
      '.ag-lite-q-row{display:flex;flex-direction:column;gap:3px;font-size:11px;}',
      '.ag-lite-q-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums;}',
      '.ag-lite-q-track{width:100%;height:5px;border-radius:999px;overflow:hidden;background:var(--ag-lite-track,rgba(128,128,128,0.18));}',
      '.ag-lite-q-fill{height:100%;border-radius:999px;transition:width .24s ease;}',
      '.ag-lite-sub-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}',
      '.ag-lite-sub-cell{padding:5px 7px;border-radius:7px;background:var(--ag-lite-surface-soft,rgba(128,128,128,0.08));border:1px solid var(--ag-lite-border,rgba(128,128,128,0.16));font-size:10.5px;}',
      '.ag-lite-sub-val{font-weight:600;font-size:11.5px;margin-top:2px;font-variant-numeric:tabular-nums;}',
      '.ag-lite-muted{opacity:.68;font-size:11px;}',
    ].join('\n');
  }

  function mountPopoverBridge(doc, opts = {}) {
    const d = doc || document;
    const win = d.defaultView || (typeof window !== 'undefined' ? window : null);
    const skin = G.__agLiteTelemetrySkin;
    const layoutMod = G.__agLiteTelemetryLayout;
    const speedMod = G.__agLiteTelemetrySpeed;

    try {
      G.localStorage?.setItem?.(STORAGE_KEY, 'bar');
    } catch {}

    let host = d.getElementById(HOST_ID);
    if (!host) {
      host = d.createElement('div');
      host.id = HOST_ID;
      host.setAttribute('data-ag-lite-telemetry-bar', '1');
      (d.body || d.documentElement).appendChild(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    while (shadow.firstChild) shadow.removeChild(shadow.firstChild);

    if (layoutMod) layoutMod.ensureLayoutStyle(shadow);
    const extraStyle = d.createElement('style');
    extraStyle.textContent = (skin?.TIER_CSS || '') + '\n' + createPopoverCss();
    shadow.appendChild(extraStyle);

    const card = d.createElement('div');
    card.className = 'ag-lite-pop-card';
    shadow.appendChild(card);

    // Header
    const hdr = d.createElement('div');
    hdr.className = 'ag-lite-pop-hdr';
    const titleEl = d.createElement('div');
    titleEl.className = 'ag-lite-pop-title';
    const actionsEl = d.createElement('div');
    actionsEl.className = 'ag-lite-pop-actions';

    const refreshBtn = d.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'ag-lite-icon-btn';
    refreshBtn.textContent = '↻';

    const gearBtn = d.createElement('button');
    gearBtn.type = 'button';
    gearBtn.className = 'ag-lite-icon-btn';
    gearBtn.setAttribute('data-ag-lite-gear', '1');
    gearBtn.textContent = '⚙';

    const closeBtn = d.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ag-lite-icon-btn';
    closeBtn.setAttribute('data-ag-lite-close', '1');
    closeBtn.textContent = '✕';

    actionsEl.appendChild(refreshBtn);
    actionsEl.appendChild(gearBtn);
    actionsEl.appendChild(closeBtn);
    hdr.appendChild(titleEl);
    hdr.appendChild(actionsEl);
    card.appendChild(hdr);

    // Context section
    const ctxSec = d.createElement('div');
    ctxSec.className = 'ag-lite-sec';
    ctxSec.setAttribute('data-ag-lite-sec', 'context');
    card.appendChild(ctxSec);

    // Speed section
    const speedSec = d.createElement('div');
    speedSec.className = 'ag-lite-sec';
    speedSec.setAttribute('data-ag-lite-sec', 'speed');
    card.appendChild(speedSec);

    // Quota section
    const quotaSec = d.createElement('div');
    quotaSec.className = 'ag-lite-sec';
    quotaSec.setAttribute('data-ag-lite-sec', 'quota');
    card.appendChild(quotaSec);

    // Subagents section
    const subSec = d.createElement('div');
    subSec.className = 'ag-lite-sec';
    subSec.setAttribute('data-ag-lite-sec', 'subagents');
    card.appendChild(subSec);

    let selectedGroupId = opts.quotaGroupId || '';
    let latestState = null;
    let latestCfg = opts.config || {};
    let destroyed = false;

    refreshBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (typeof opts.onRefresh === 'function') opts.onRefresh();
    });

    const handleCompact = (ev) => {
      if (ev) ev.stopPropagation();
      if (typeof opts.onCompact === 'function') {
        opts.onCompact();
      } else if (win && typeof win.dispatchEvent === 'function' && typeof win.CustomEvent === 'function') {
        win.dispatchEvent(new win.CustomEvent('ag-lite:compact'));
      }
    };

    const renderContext = (speed, lang) => {
      const t = I18N[lang] || I18N.en;
      const pal = skin ? skin.hostPal(d, win) : { sysSlice: '#60a5fa', msgSlice: '#34d399', toolSlice: '#f59e0b' };
      const fmtTok = skin ? skin.fmtTok : (n) => String(n ?? '--');
      while (ctxSec.firstChild) ctxSec.removeChild(ctxSec.firstChild);

      const sHdr = d.createElement('div');
      sHdr.className = 'ag-lite-sec-hdr';
      const sTitle = d.createElement('span');
      sTitle.textContent = t.contextHeader;
      sHdr.appendChild(sTitle);

      const badges = d.createElement('span');
      badges.style.cssText = 'display:inline-flex;gap:4px;align-items:center;';
      const ctx = speed?.context || null;
      if (ctx?.compacted) {
        const b = d.createElement('span');
        b.className = 'ag-lite-badge';
        b.textContent = t.compacted;
        badges.appendChild(b);
      }
      if (speed?.routeMismatch) {
        const b = d.createElement('span');
        b.className = 'ag-lite-badge warn';
        b.textContent = t.routeMismatch;
        if (skin) b.title = skin.routeTip(speed, lang);
        badges.appendChild(b);
      }
      sHdr.appendChild(badges);
      ctxSec.appendChild(sHdr);

      if (!ctx || typeof ctx.usedTokens !== 'number') {
        const empty = d.createElement('div');
        empty.className = 'ag-lite-muted';
        empty.textContent = t.noContext;
        ctxSec.appendChild(empty);
        return;
      }

      const meta = d.createElement('div');
      meta.className = 'ag-lite-ctx-meta';
      const pctVal = typeof ctx.usedFraction === 'number'
        ? Math.max(0, Math.min(100, Math.round(ctx.usedFraction * 100)))
        : null;
      const leftTxt = d.createElement('span');
      leftTxt.textContent = pctVal !== null ? `${pctVal}%` : fmtTok(ctx.usedTokens);
      if (pctVal !== null && pctVal >= 80) leftTxt.style.color = pctVal >= 90 ? '#ef4444' : '#f59e0b';
      leftTxt.style.fontWeight = '700';

      const rightTxt = d.createElement('span');
      rightTxt.className = 'ag-lite-ctx-sub';
      rightTxt.textContent = ctx.maxTokens
        ? `${fmtTok(ctx.usedTokens)} / ${fmtTok(ctx.maxTokens)}${ctx.model ? ` · ${ctx.model}` : ''}`
        : `${fmtTok(ctx.usedTokens)}${ctx.model ? ` · ${ctx.model}` : ''}`;
      meta.appendChild(leftTxt);
      meta.appendChild(rightTxt);
      ctxSec.appendChild(meta);

      const ratios = computeLayerRatios(speed);
      const bar = d.createElement('div');
      bar.className = 'ag-lite-stack-bar';

      if (ratios && pctVal !== null) {
        const occ = Math.max(0.02, Math.min(1, ctx.usedFraction));
        const makeSeg = (ratio, color) => {
          const seg = d.createElement('div');
          seg.className = 'ag-lite-stack-seg';
          seg.style.width = `${Math.max(0, Math.min(100, ratio * occ * 100)).toFixed(2)}%`;
          seg.style.background = color;
          return seg;
        };
        bar.appendChild(makeSeg(ratios.system, pal.sysSlice));
        bar.appendChild(makeSeg(ratios.messages, pal.msgSlice));
        bar.appendChild(makeSeg(ratios.tools, pal.toolSlice));
        ctxSec.appendChild(bar);

        const legend = d.createElement('div');
        legend.className = 'ag-lite-legend';
        const items = [
          [t.sysLabel, ratios.system, ratios.tokens.system, pal.sysSlice],
          [t.msgLabel, ratios.messages, ratios.tokens.messages, pal.msgSlice],
          [t.toolLabel, ratios.tools, ratios.tokens.tools, pal.toolSlice],
        ];
        for (const [label, share, tokCount, color] of items) {
          const item = d.createElement('span');
          item.className = 'ag-lite-legend-item';
          const sw = d.createElement('span');
          sw.className = 'ag-lite-swatch';
          sw.style.background = color;
          const tx = d.createElement('span');
          tx.textContent = `${label} ${Math.round(share * 100)}% (${fmtTok(tokCount)})`;
          item.appendChild(sw);
          item.appendChild(tx);
          legend.appendChild(item);
        }
        ctxSec.appendChild(legend);
      } else {
        const fill = d.createElement('div');
        fill.className = 'ag-lite-stack-seg';
        fill.style.width = `${pctVal !== null ? pctVal : 0}%`;
        fill.style.background = pctVal >= 85 ? '#ef4444' : pctVal >= 65 ? '#f59e0b' : '#10b981';
        bar.appendChild(fill);
        ctxSec.appendChild(bar);
      }

      if (pctVal !== null && pctVal >= 80) {
        const row = d.createElement('div');
        row.className = 'ag-lite-compact-row';
        const msg = d.createElement('span');
        msg.textContent = t.compactHint;
        const btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-lite-compact-btn';
        btn.setAttribute('data-ag-lite-compact', '1');
        btn.textContent = t.compactBtn;
        btn.addEventListener('click', handleCompact);
        row.appendChild(msg);
        row.appendChild(btn);
        ctxSec.appendChild(row);
      }
    };

    const renderQuota = (groups, speed, lang) => {
      const t = I18N[lang] || I18N.en;
      while (quotaSec.firstChild) quotaSec.removeChild(quotaSec.firstChild);

      const sHdr = d.createElement('div');
      sHdr.className = 'ag-lite-sec-hdr';
      const sTitle = d.createElement('span');
      sTitle.textContent = t.quotaHeader;
      sHdr.appendChild(sTitle);
      quotaSec.appendChild(sHdr);

      const list = Array.isArray(groups) ? groups : [];
      if (!list.length) {
        const empty = d.createElement('div');
        empty.className = 'ag-lite-muted';
        empty.textContent = t.noQuota;
        quotaSec.appendChild(empty);
        return;
      }

      const active = skin
        ? skin.resolveQuotaGroup(list, selectedGroupId, speed?.model || speed?.context?.model)
        : list[0];
      if (active?.id) selectedGroupId = active.id;

      if (list.length > 1) {
        const tabs = d.createElement('div');
        tabs.className = 'ag-lite-q-tabs';
        for (const grp of list) {
          const tab = d.createElement('button');
          tab.type = 'button';
          tab.className = 'ag-lite-q-tab' + (grp === active ? ' active' : '');
          tab.textContent = grp.name || grp.id;
          tab.addEventListener('click', (ev) => {
            ev.stopPropagation();
            selectedGroupId = grp.id || '';
            update(latestState, latestCfg);
            if (typeof opts.onQuotaGroupSelect === 'function') opts.onQuotaGroupSelect(selectedGroupId);
          });
          tabs.appendChild(tab);
        }
        quotaSec.appendChild(tabs);
      }

      const renderWinRow = (label, w) => {
        if (!w || !w.available || typeof w.remaining !== 'number') return;
        const row = d.createElement('div');
        row.className = 'ag-lite-q-row';
        const top = d.createElement('div');
        top.className = 'ag-lite-q-top';
        const lSpan = d.createElement('span');
        lSpan.textContent = label;
        const rSpan = d.createElement('span');
        const remPct = Math.max(0, Math.min(100, Math.round(w.remaining * 100)));
        const resetTxt = fmtResetCountdown(w.resetAt, lang);
        rSpan.textContent = resetTxt ? `${remPct}% · ${resetTxt}` : `${remPct}%`;
        top.appendChild(lSpan);
        top.appendChild(rSpan);

        const track = d.createElement('div');
        track.className = 'ag-lite-q-track';
        const fill = d.createElement('div');
        fill.className = 'ag-lite-q-fill';
        fill.style.width = `${remPct}%`;
        fill.style.background = remPct <= 15 ? '#ef4444' : remPct <= 35 ? '#f59e0b' : '#10b981';
        track.appendChild(fill);

        row.appendChild(top);
        row.appendChild(track);
        quotaSec.appendChild(row);
      };

      renderWinRow(t.win5h, active?.windows?.['5h']);
      if (latestCfg?.telemetryQuotaMode !== 'compact') {
        renderWinRow(t.winWeekly, active?.windows?.weekly);
      } else if (active?.windows?.weekly?.available) {
        renderWinRow(t.winWeekly, active.windows.weekly);
      }
    };

    const renderSubagents = (taskUsage, lang) => {
      const t = I18N[lang] || I18N.en;
      const fmtTok = skin ? skin.fmtTok : (n) => String(n ?? '--');
      while (subSec.firstChild) subSec.removeChild(subSec.firstChild);

      if (!taskUsage || (!taskUsage.subagents && !taskUsage.subagentTokens)) {
        subSec.style.display = 'none';
        return;
      }
      subSec.style.display = 'flex';
      const sHdr = d.createElement('div');
      sHdr.className = 'ag-lite-sec-hdr';
      const sTitle = d.createElement('span');
      sTitle.textContent = t.subHeader;
      const countBadge = d.createElement('span');
      countBadge.className = 'ag-lite-badge';
      countBadge.textContent = `${taskUsage.loadedSubagents ?? 0}/${taskUsage.subagents ?? 0}`;
      sHdr.appendChild(sTitle);
      sHdr.appendChild(countBadge);
      subSec.appendChild(sHdr);

      const grid = d.createElement('div');
      grid.className = 'ag-lite-sub-grid';
      const cells = [
        [t.subOwn, fmtTok(taskUsage.ownTokens)],
        [t.subAgents, fmtTok(taskUsage.subagentTokens)],
        [t.subTotal, fmtTok(taskUsage.tokens?.totalTokens)],
      ];
      for (const [lbl, val] of cells) {
        const cell = d.createElement('div');
        cell.className = 'ag-lite-sub-cell';
        const lDiv = d.createElement('div');
        lDiv.className = 'ag-lite-muted';
        lDiv.textContent = lbl;
        const vDiv = d.createElement('div');
        vDiv.className = 'ag-lite-sub-val';
        vDiv.textContent = val;
        cell.appendChild(lDiv);
        cell.appendChild(vDiv);
        grid.appendChild(cell);
      }
      subSec.appendChild(grid);
    };

    function update(state, cfg) {
      if (destroyed) return;
      latestState = state || {};
      latestCfg = cfg || latestCfg || {};
      const lang = resolveLang(d, latestCfg.language);
      const t = I18N[lang] || I18N.en;

      if (skin) skin.syncHostSkin(host, d, win);
      titleEl.textContent = t.title;
      refreshBtn.title = t.refresh;
      refreshBtn.setAttribute('aria-label', t.refresh);

      const snap = latestState.snapshot || null;
      const speed = snap?.speed || null;
      renderContext(speed, lang);

      while (speedSec.firstChild) speedSec.removeChild(speedSec.firstChild);
      if (speedMod) {
        const speedState = speedMod.renderSpeedCard(d, speed, {
          language: lang,
          metrics: latestCfg.telemetryMetrics,
          onCacheModeChange: opts.onCacheModeChange,
        });
        speedSec.appendChild(speedState.card);
      }

      renderQuota(snap?.groups, speed, lang);
      renderSubagents(speed?.taskUsage, lang);

      if (layoutMod) {
        layoutMod.enhancePopover(card, {
          language: lang,
          cardOrder: latestCfg.telemetryCardOrder,
          onClose: opts.onClose,
        });
      }
    }

    function position(anchor) {
      if (skin && anchor) skin.fitCardPopup(host, anchor, win);
    }

    function destroy() {
      destroyed = true;
      if (layoutMod) layoutMod.cleanup(shadow);
      if (host && host.parentNode) host.parentNode.removeChild(host);
    }

    update(opts.state, opts.config);
    return { host, card, update, position, destroy };
  }

  function unmountPopoverBridge(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const host = d?.getElementById?.(HOST_ID);
    if (host && host.parentNode) host.parentNode.removeChild(host);
  }

  G.__agLiteTelemetryBridge = Object.freeze({
    STORAGE_KEY,
    HOST_ID,
    computeLayerRatios,
    detectCamp,
    mountPopoverBridge,
    unmountPopoverBridge,
  });
})();
