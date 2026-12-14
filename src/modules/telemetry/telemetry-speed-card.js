/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only) and ATtacK030130/antigrative-dashboard (MIT)
 */
(function initAgLiteTelemetrySpeedCard() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteTelemetrySpeed) return;

  const SPEED_CARD_ATTR = 'data-ag-lite-telemetry-speed-card';
  const CACHE_MODE_KEY = 'agLite.telemetryCacheMode.v1';

  const LOCALES_TABLE = {
    'zh-CN': {
      tpsLabel: '输出速率',
      ttftLabel: '首字延迟',
      cacheLabel: '缓存命中',
      latestTag: '最近',
      avgTag: '平均',
      toggleTip: '点击切换最近单次 / 会话平均缓存命中率',
      breakTag: '中断',
    },
    en: {
      tpsLabel: 'TPS',
      ttftLabel: 'TTFT',
      cacheLabel: 'Cache Hit',
      latestTag: 'Latest',
      avgTag: 'Avg',
      toggleTip: 'Click to toggle Latest vs Avg cache hit rate',
      breakTag: 'Break',
    },
  };

  function resolveLang(langPref) {
    if (G.__agLiteTheme && typeof G.__agLiteTheme.resolveLang === 'function') {
      return G.__agLiteTheme.resolveLang(langPref, typeof document !== 'undefined' ? document : null, G);
    }
    if (langPref === 'zh-CN' || langPref === 'en') return langPref;
    const nav = String((typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
    return nav.startsWith('zh') ? 'zh-CN' : 'en';
  }

  function readCacheMode() {
    try {
      const val = G.localStorage?.getItem?.(CACHE_MODE_KEY);
      return val === 'avg' ? 'avg' : 'latest';
    } catch {
      return 'latest';
    }
  }

  function writeCacheMode(mode) {
    const clean = mode === 'avg' ? 'avg' : 'latest';
    try {
      G.localStorage?.setItem?.(CACHE_MODE_KEY, clean);
    } catch {}
    return clean;
  }

  function formatTps(val) {
    if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return '--';
    return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} tok/s`;
  }

  function formatTtft(sec) {
    if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return '--';
    if (sec < 1) return `${Math.round(sec * 1000)} ms`;
    return `${sec.toFixed(2)} s`;
  }

  function formatCacheRate(rate) {
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) return '--';
    return `${Math.min(100, Math.max(0, Math.round(rate * 100)))}%`;
  }

  function resolveScopeHint(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const scope = d?.documentElement?.getAttribute?.('data-ag-lite-scope') || G.__agLiteRemoteAuthority || '';
    return String(scope || '').trim();
  }

  function resolveEnabledMetrics(rawMetrics) {
    const rawList = Array.isArray(rawMetrics)
      ? rawMetrics
      : typeof rawMetrics === 'string' && rawMetrics.trim()
      ? rawMetrics.split(',')
      : [];
    const cleaned = rawList
      .map((s) => {
        const k = String(s || '').trim().toLowerCase();
        return k === 'speed' ? 'tps' : k;
      })
      .filter((k) => k === 'tps' || k === 'ttft' || k === 'cache');
    return new Set(cleaned.length > 0 ? cleaned : ['tps', 'ttft', 'cache']);
  }

  function renderSpeedCard(doc, speed, opts = {}) {
    const d = doc || document;
    const t = LOCALES_TABLE[resolveLang(opts.language)] || LOCALES_TABLE.en;
    const enabledMetrics = resolveEnabledMetrics(opts.metrics);
    const card = d.createElement('div');
    card.setAttribute(SPEED_CARD_ATTR, '1');
    card.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;width:100%;';

    const state = {
      card,
      cacheMode: opts.cacheMode || readCacheMode(),
      tpsVal: null,
      ttftVal: null,
      cacheBtn: null,
      cacheVal: null,
      cacheTag: null,
    };

    const makeCell = (titleText) => {
      const box = d.createElement('div');
      box.style.cssText = 'padding:6px 8px;border-radius:8px;background:var(--ag-lite-surface-soft,rgba(128,128,128,0.08));border:1px solid var(--ag-lite-border,rgba(128,128,128,0.16));display:flex;flex-direction:column;gap:2px;min-width:0;';
      const lbl = d.createElement('div');
      lbl.style.cssText = 'font-size:10px;opacity:0.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;justify-content:space-between;gap:4px;';
      const lblText = d.createElement('span');
      lblText.textContent = titleText;
      lbl.appendChild(lblText);
      const val = d.createElement('div');
      val.style.cssText = 'font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      box.appendChild(lbl);
      box.appendChild(val);
      return { box, lbl, val };
    };

    if (enabledMetrics.has('tps')) {
      const tpsCell = makeCell(t.tpsLabel);
      state.tpsVal = tpsCell.val;
      card.appendChild(tpsCell.box);
    }
    if (enabledMetrics.has('ttft')) {
      const ttftCell = makeCell(t.ttftLabel);
      state.ttftVal = ttftCell.val;
      card.appendChild(ttftCell.box);
    }
    if (enabledMetrics.has('cache')) {
      const cacheCell = makeCell(t.cacheLabel);
      const tag = d.createElement('span');
      tag.style.cssText = 'font-size:9px;padding:0 4px;border-radius:4px;background:rgba(96,165,250,0.16);color:#60a5fa;flex:0 0 auto;';
      cacheCell.lbl.appendChild(tag);
      cacheCell.box.style.cursor = 'pointer';
      cacheCell.box.title = t.toggleTip;
      cacheCell.box.setAttribute('role', 'button');
      cacheCell.box.setAttribute('tabindex', '0');
      const toggle = (ev) => {
        if (ev) ev.stopPropagation();
        state.cacheMode = writeCacheMode(state.cacheMode === 'latest' ? 'avg' : 'latest');
        updateSpeedCard(state, state._lastSpeed, opts);
        if (typeof opts.onCacheModeChange === 'function') opts.onCacheModeChange(state.cacheMode);
      };
      cacheCell.box.addEventListener('click', toggle);
      cacheCell.box.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggle(ev);
        }
      });
      state.cacheBtn = cacheCell.box;
      state.cacheTag = tag;
      state.cacheVal = cacheCell.val;
      card.appendChild(cacheCell.box);
    }

    const visibleCount = card.childElementCount;
    if (visibleCount > 0 && visibleCount < 3) {
      card.style.gridTemplateColumns = `repeat(${visibleCount},minmax(0,1fr))`;
    }
    if (visibleCount === 0) {
      card.style.display = 'none';
    }

    updateSpeedCard(state, speed, opts);
    return state;
  }

  function updateSpeedCard(state, speed, opts = {}) {
    if (!state) return;
    state._lastSpeed = speed || null;
    const t = LOCALES_TABLE[resolveLang(opts.language)] || LOCALES_TABLE.en;
    const tps = speed?.latestTps ?? speed?.tps ?? speed?.sessionTps ?? null;
    const ttft = speed?.latestTtftSeconds ?? speed?.ttftSeconds ?? speed?.sessionTtftSeconds ?? null;
    if (state.tpsVal) state.tpsVal.textContent = formatTps(tps);
    if (state.ttftVal) state.ttftVal.textContent = formatTtft(ttft);
    if (state.cacheVal && state.cacheTag) {
      const mode = state.cacheMode === 'avg' ? 'avg' : 'latest';
      const rate = mode === 'latest'
        ? (speed?.latestCacheRate ?? speed?.cache?.latestHitRate ?? speed?.avgCacheRate ?? speed?.cache?.hitRate ?? null)
        : (speed?.avgCacheRate ?? speed?.cache?.hitRate ?? speed?.latestCacheRate ?? null);
      state.cacheTag.textContent = mode === 'latest' ? t.latestTag : t.avgTag;
      const brk = mode === 'latest' && speed?.cache?.latestBreak ? ` (${t.breakTag})` : '';
      state.cacheVal.textContent = formatCacheRate(rate) + brk;
    }
  }

  G.__agLiteTelemetrySpeed = Object.freeze({
    SPEED_CARD_ATTR,
    LOCALES_TABLE,
    readCacheMode,
    writeCacheMode,
    resolveScopeHint,
    formatTps,
    formatTtft,
    formatCacheRate,
    renderSpeedCard,
    updateSpeedCard,
  });
})();
