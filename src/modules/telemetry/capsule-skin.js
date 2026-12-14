/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only) and ATtacK030130/antigrative-dashboard (MIT)
 */
(function initAgLiteTelemetrySkin() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteTelemetrySkin) return;

  const THEME_ATTR = 'data-ag-lite-theme';
  const LIGHT_ATTR = 'data-ag-lite-light';
  const TIER_CSS = [
    '.ag-lite-cap-row{display:flex;align-items:center;gap:6px;width:100%;font-size:11px;line-height:1.3;}',
    '.ag-lite-cap-track{position:relative;flex:1 1 auto;height:6px;border-radius:999px;background:var(--ag-lite-track,rgba(128,128,128,0.22));overflow:hidden;}',
    '.ag-lite-cap-fill{height:100%;border-radius:999px;transition:width .24s ease,background-color .2s ease;}',
    '.ag-lite-tier-ok{background:#10b981;color:#10b981;}',
    '.ag-lite-tier-warn{background:#f59e0b;color:#f59e0b;}',
    '.ag-lite-tier-crit{background:#ef4444;color:#ef4444;}',
  ].join('\n');

  const SHADOW_CSS = [
    ':host{all:initial;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:inherit;}',
    '*{box-sizing:border-box;}',
    '.ag-lite-fb-wrap{display:inline-flex;align-items:center;gap:8px;padding:3px 10px;border-radius:999px;border:1px solid var(--ag-lite-border,rgba(128,128,128,0.26));background:var(--ag-lite-pill-bg,rgba(255,255,255,0.04));color:var(--ag-lite-fg,#e5e7eb);font-size:11.5px;line-height:1.4;cursor:pointer;user-select:none;transition:border-color .16s ease,background .16s ease;max-width:100%;overflow:hidden;}',
    '.ag-lite-fb-wrap:hover{border-color:var(--ag-lite-border-hover,rgba(128,128,128,0.5));}',
    `:host([${LIGHT_ATTR}="1"]) .ag-lite-fb-wrap{background:rgba(15,23,42,0.04);color:#0f172a;border-color:rgba(15,23,42,0.16);}`,
    `:host([${LIGHT_ATTR}="1"]) .ag-lite-fb-wrap:hover{border-color:rgba(15,23,42,0.34);background:rgba(15,23,42,0.07);}`,
    '.ag-lite-fb-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:#10b981;}',
    '.ag-lite-fb-dot.warn{background:#f59e0b;}',
    '.ag-lite-fb-dot.crit{background:#ef4444;}',
    '.ag-lite-fb-dot.off{background:#6b7280;}',
    '.ag-lite-fb-seg{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
    '.ag-lite-fb-sep{opacity:.35;flex:0 0 auto;}',
    '.ag-lite-fb-muted{opacity:.68;}',
  ].join('\n');

  const FB_I18N = {
    'zh-CN': {
      ctx: '上下文',
      quota5h: '5h',
      quotaWk: '周',
      tps: '速度',
      cache: '缓存',
      loading: '遥测同步中…',
      offline: '未连接',
      noData: '暂无上下文数据',
      compactBtn: '压缩 /compact',
      routeTip: '路由模型与选中模型不一致',
    },
    en: {
      ctx: 'Ctx',
      quota5h: '5h',
      quotaWk: 'Wk',
      tps: 'Speed',
      cache: 'Cache',
      loading: 'Syncing…',
      offline: 'Offline',
      noData: 'No context data',
      compactBtn: '/compact',
      routeTip: 'Routed model differs from selected model',
    },
  };

  function resolveLang(doc, langPref) {
    if (G.__agLiteTheme && typeof G.__agLiteTheme.resolveLang === 'function') {
      return G.__agLiteTheme.resolveLang(langPref, doc, G);
    }
    if (langPref === 'zh-CN' || langPref === 'en') return langPref;
    const raw = String((typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
    return raw.startsWith('zh') ? 'zh-CN' : 'en';
  }

  function isDark(doc, win) {
    if (G.__agLiteTheme && typeof G.__agLiteTheme.isDark === 'function') {
      return G.__agLiteTheme.isDark(doc, win);
    }
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const attr = d?.documentElement?.getAttribute?.(THEME_ATTR);
    if (attr === 'light') return false;
    if (attr === 'dark') return true;
    return true;
  }

  function hostPal(doc, win) {
    const dark = isDark(doc, win);
    return dark
      ? {
          dark: true,
          bg: '#18181b',
          surface: '#222226',
          surfaceSoft: 'rgba(255,255,255,0.05)',
          border: 'rgba(255,255,255,0.12)',
          borderStrong: 'rgba(255,255,255,0.22)',
          fg: '#f4f4f5',
          muted: '#a1a1aa',
          track: 'rgba(255,255,255,0.12)',
          accent: '#60a5fa',
          sysSlice: '#60a5fa',
          msgSlice: '#34d399',
          toolSlice: '#f59e0b',
        }
      : {
          dark: false,
          bg: '#ffffff',
          surface: '#f4f4f5',
          surfaceSoft: 'rgba(15,23,42,0.04)',
          border: 'rgba(15,23,42,0.14)',
          borderStrong: 'rgba(15,23,42,0.26)',
          fg: '#0f172a',
          muted: '#52525b',
          track: 'rgba(15,23,42,0.11)',
          accent: '#2563eb',
          sysSlice: '#2563eb',
          msgSlice: '#059669',
          toolSlice: '#d97706',
        };
  }

  function syncHostSkin(node, doc, win) {
    const d = doc || node?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (G.__agLiteTheme && typeof G.__agLiteTheme.syncThemeAttr === 'function') {
      G.__agLiteTheme.syncThemeAttr(d, win);
    }
    const dark = isDark(d, win);
    if (node && typeof node.setAttribute === 'function') {
      if (dark) node.removeAttribute(LIGHT_ATTR);
      else node.setAttribute(LIGHT_ATTR, '1');
    }
    return !dark;
  }

  function hookHistory(win, onRoute) {
    const w = win || (typeof window !== 'undefined' ? window : null);
    if (!w || !w.history || w.__agLiteHistoryHooked) return () => {};
    const origPush = w.history.pushState;
    const origReplace = w.history.replaceState;
    const notify = () => {
      try {
        if (typeof onRoute === 'function') onRoute();
      } catch {}
    };
    if (typeof origPush === 'function') {
      w.history.pushState = function wrappedPushState() {
        const res = origPush.apply(this, arguments);
        notify();
        return res;
      };
    }
    if (typeof origReplace === 'function') {
      w.history.replaceState = function wrappedReplaceState() {
        const res = origReplace.apply(this, arguments);
        notify();
        return res;
      };
    }
    w.__agLiteHistoryHooked = true;
    return () => {
      if (typeof origPush === 'function') w.history.pushState = origPush;
      if (typeof origReplace === 'function') w.history.replaceState = origReplace;
      delete w.__agLiteHistoryHooked;
    };
  }

  function qKind(group) {
    const id = String(group?.id || group?.name || '').toLowerCase();
    if (/claude|anthropic|gpt|openai|\bo[134]\b/.test(id)) return 'claude';
    if (/argon|wtu/.test(id)) return 'argon';
    if (/gemini|google|carbon|hydrogen/.test(id)) return 'gemini';
    return 'other';
  }

  function chooseQuotaGroupFallback(groups, modelHint) {
    const list = Array.isArray(groups) ? groups : [];
    if (!list.length) return null;
    const hint = String(modelHint || '').toLowerCase();
    if (hint) {
      const wantsClaude = /claude|sonnet|opus|haiku|gpt|openai|\bo[134]\b|codex/.test(hint);
      const wantsArgon = /argon|wtu/.test(hint);
      const wantKind = wantsClaude ? 'claude' : wantsArgon ? 'argon' : 'gemini';
      const match = list.find((g) => qKind(g) === wantKind);
      if (match) return match;
    }
    return list[0];
  }

  function resolveQuotaGroup(groups, selectedId, modelHint) {
    const list = Array.isArray(groups) ? groups : [];
    if (!list.length) return null;
    if (selectedId) {
      const exact = list.find((g) => g && g.id === selectedId);
      if (exact) return exact;
    }
    return chooseQuotaGroupFallback(list, modelHint);
  }

  function fmtTok(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '--';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2).replace(/\.0+$/, '')}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
    return String(Math.round(n));
  }

  function routeTip(speed, langPref) {
    if (!speed || speed.routeMismatch !== true) return '';
    const lang = resolveLang(null, langPref);
    const label = FB_I18N[lang].routeTip;
    const parts = [label];
    if (speed.selectedModel) parts.push(`UI: ${speed.selectedModel}`);
    if (speed.routedModel) parts.push(`Route: ${speed.routedModel}`);
    return parts.join(' | ');
  }

  function clearCardFit(el) {
    if (!el || !el.style) return;
    el.style.left = '';
    el.style.right = '';
    el.style.top = '';
    el.style.bottom = '';
    el.style.maxHeight = '';
  }

  function fitCardPopup(popup, anchor, win) {
    if (!popup || !anchor || !popup.style) return;
    const w = win || (typeof window !== 'undefined' ? window : null);
    if (!w) return;
    clearCardFit(popup);
    const vw = Math.max(320, Number(w.innerWidth) || 800);
    const vh = Math.max(240, Number(w.innerHeight) || 600);
    const aRect = typeof anchor.getBoundingClientRect === 'function' ? anchor.getBoundingClientRect() : null;
    if (!aRect) return;
    const popWidth = Math.min(340, vw - 24);
    const left = Math.max(12, Math.min(vw - popWidth - 12, aRect.left));
    const spaceAbove = aRect.top - 16;
    const spaceBelow = vh - aRect.bottom - 16;
    popup.style.position = 'fixed';
    popup.style.left = `${Math.round(left)}px`;
    if (spaceAbove >= 220 || spaceAbove >= spaceBelow) {
      popup.style.bottom = `${Math.round(vh - aRect.top + 8)}px`;
      popup.style.maxHeight = `${Math.max(180, Math.round(spaceAbove))}px`;
    } else {
      popup.style.top = `${Math.round(aRect.bottom + 8)}px`;
      popup.style.maxHeight = `${Math.max(180, Math.round(spaceBelow))}px`;
    }
  }

  function applyFbLabels(dom, langPref) {
    if (!dom) return;
    const t = FB_I18N[resolveLang(null, langPref)] || FB_I18N.en;
    if (dom.ctxLabel) dom.ctxLabel.textContent = t.ctx;
    if (dom.cacheLabel) dom.cacheLabel.textContent = t.cache;
    if (dom.quotaLabel) dom.quotaLabel.textContent = t.quota5h;
  }

  function createFallbackDom(doc) {
    const d = doc || document;
    const wrap = d.createElement('button');
    wrap.type = 'button';
    wrap.className = 'ag-lite-fb-wrap';

    const dot = d.createElement('span');
    dot.className = 'ag-lite-fb-dot off';

    const ctxSeg = d.createElement('span');
    ctxSeg.className = 'ag-lite-fb-seg';
    const ctxLabel = d.createElement('span');
    ctxLabel.className = 'ag-lite-fb-muted';
    const ctxVal = d.createElement('span');
    ctxVal.textContent = '--';
    ctxSeg.appendChild(ctxLabel);
    ctxSeg.appendChild(ctxVal);

    const sepCache = d.createElement('span');
    sepCache.className = 'ag-lite-fb-sep';
    sepCache.textContent = '·';

    const cacheSeg = d.createElement('span');
    cacheSeg.className = 'ag-lite-fb-seg';
    const cacheLabel = d.createElement('span');
    cacheLabel.className = 'ag-lite-fb-muted';
    const cacheVal = d.createElement('span');
    cacheVal.textContent = '--';
    cacheSeg.appendChild(cacheLabel);
    cacheSeg.appendChild(cacheVal);

    const sep1 = d.createElement('span');
    sep1.className = 'ag-lite-fb-sep';
    sep1.textContent = '·';

    const quotaSeg = d.createElement('span');
    quotaSeg.className = 'ag-lite-fb-seg';
    const quotaLabel = d.createElement('span');
    quotaLabel.className = 'ag-lite-fb-muted';
    const quotaVal = d.createElement('span');
    quotaVal.textContent = '--';
    quotaSeg.appendChild(quotaLabel);
    quotaSeg.appendChild(quotaVal);

    wrap.appendChild(dot);
    wrap.appendChild(ctxSeg);
    wrap.appendChild(sepCache);
    wrap.appendChild(cacheSeg);
    wrap.appendChild(sep1);
    wrap.appendChild(quotaSeg);

    return {
      wrap,
      dot,
      ctxSeg,
      ctxLabel,
      ctxVal,
      sepCache,
      cacheSeg,
      cacheLabel,
      cacheVal,
      sep1,
      quotaSeg,
      quotaLabel,
      quotaVal,
    };
  }

  function resolveCapsuleCacheRate(speed) {
    if (!speed || typeof speed !== 'object') return null;
    const mode = G.__agLiteTelemetrySpeed?.readCacheMode?.() === 'avg' ? 'avg' : 'latest';
    const rate =
      mode === 'latest'
        ? speed.latestCacheRate ?? speed.cache?.latestHitRate ?? speed.avgCacheRate ?? speed.cache?.hitRate ?? null
        : speed.avgCacheRate ?? speed.cache?.hitRate ?? speed.latestCacheRate ?? speed.cache?.latestHitRate ?? null;
    return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 ? rate : null;
  }

  function paintFallbackDom(dom, state, cfg) {
    if (!dom) return;
    applyFbLabels(dom, cfg?.language);
    const snap = state?.snapshot || null;
    const speed = snap?.speed || null;
    const ctx = speed?.context || null;
    const conn = snap?.connection || 'offline';

    dom.dot.className = 'ag-lite-fb-dot';
    if (conn === 'offline' && !ctx) dom.dot.classList.add('off');
    else if (ctx && typeof ctx.usedFraction === 'number') {
      if (ctx.usedFraction >= 0.85) dom.dot.classList.add('crit');
      else if (ctx.usedFraction >= 0.65) dom.dot.classList.add('warn');
    }

    if (ctx && typeof ctx.usedFraction === 'number') {
      const pct = Math.max(0, Math.min(100, Math.round(ctx.usedFraction * 100)));
      dom.ctxVal.textContent = `${pct}%`;
      if (dom.ctxSeg && typeof ctx.usedTokens === 'number') {
        dom.ctxSeg.title = ctx.maxTokens ? `${fmtTok(ctx.usedTokens)} / ${fmtTok(ctx.maxTokens)}` : fmtTok(ctx.usedTokens);
      }
    } else if (ctx && typeof ctx.usedTokens === 'number') {
      dom.ctxVal.textContent = fmtTok(ctx.usedTokens);
    } else {
      dom.ctxVal.textContent = '--';
      if (dom.ctxSeg) dom.ctxSeg.title = '';
    }

    const cacheRate = resolveCapsuleCacheRate(speed);
    if (dom.cacheSeg && dom.sepCache && dom.cacheVal) {
      if (cacheRate !== null) {
        dom.cacheSeg.style.display = 'inline-flex';
        dom.sepCache.style.display = 'inline';
        dom.cacheVal.textContent = `${Math.min(100, Math.max(0, Math.round(cacheRate * 100)))}%`;
      } else {
        dom.cacheSeg.style.display = 'none';
        dom.sepCache.style.display = 'none';
      }
    }

    const qGroup = resolveQuotaGroup(snap?.groups, cfg?.quotaGroupId, speed?.model || ctx?.model);
    const w5 = qGroup?.windows?.['5h'];
    const wk = qGroup?.windows?.weekly;
    const parts = [];
    if (w5?.available && typeof w5.remaining === 'number') {
      parts.push(`${Math.round(w5.remaining * 100)}%`);
    }
    if (cfg?.telemetryQuotaMode === 'both' && wk?.available && typeof wk.remaining === 'number') {
      const t = FB_I18N[resolveLang(null, cfg?.language)] || FB_I18N.en;
      parts.push(`${t.quotaWk} ${Math.round(wk.remaining * 100)}%`);
    }
    if (parts.length > 0) {
      dom.quotaSeg.style.display = 'inline-flex';
      dom.sep1.style.display = 'inline';
      dom.quotaVal.textContent = parts.join(' / ');
    } else {
      dom.quotaSeg.style.display = 'none';
      dom.sep1.style.display = 'none';
    }
  }

  function createStaticSkins() {
    return {
      bar: { id: 'bar', name: 'Bar' },
    };
  }

  G.__agLiteTelemetrySkin = Object.freeze({
    THEME_ATTR,
    LIGHT_ATTR,
    TIER_CSS,
    SHADOW_CSS,
    FB_I18N,
    hostPal,
    isDark,
    syncHostSkin,
    hookHistory,
    qKind,
    chooseQuotaGroupFallback,
    resolveQuotaGroup,
    fmtTok,
    routeTip,
    clearCardFit,
    fitCardPopup,
    applyFbLabels,
    createFallbackDom,
    paintFallbackDom,
    createStaticSkins,
  });
})();
