/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only) and ATtacK030130/antigrative-dashboard (MIT)
 */
(function initAgLiteTelemetryLayout() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteTelemetryLayout) return;

  const SK = 'agLite.telemetryLayout.v1';
  const CMK = 'agLite.telemetryCacheMode.v1';
  const SA = 'data-ag-lite-layout-style';
  const LIGHT_ATTR = 'data-ag-lite-light';
  const DEFAULT_ORDER = ['context', 'speed', 'quota', 'subagents'];

  const L = {
    'zh-CN': {
      title: '上下文与配额遥测',
      settingsTip: '打开插件设置',
      closeTip: '关闭面板',
      dragTip: '可点击标题栏齿轮配置遥测卡片',
    },
    en: {
      title: 'Context & Quota Telemetry',
      settingsTip: 'Open plugin settings',
      closeTip: 'Close panel',
      dragTip: 'Click the gear icon to configure telemetry cards',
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

  function normalizeCardOrder(order) {
    const out = [];
    const seen = new Set();
    const list = Array.isArray(order)
      ? order
      : typeof order === 'string' && order.trim()
      ? order.split(',')
      : [];
    for (const item of list) {
      let k = String(item || '').trim().toLowerCase();
      if (k === 'ctx') k = 'context';
      else if (k === 'perf') k = 'speed';
      if (DEFAULT_ORDER.includes(k) && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
    for (const def of DEFAULT_ORDER) {
      if (!seen.has(def)) out.push(def);
    }
    return out;
  }

  function readLayout() {
    try {
      const raw = G.localStorage?.getItem?.(SK);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            order: normalizeCardOrder(parsed.order),
          };
        }
      }
    } catch {}
    return { order: [...DEFAULT_ORDER] };
  }

  function writeLayout(layout) {
    const next = { order: normalizeCardOrder(layout?.order) };
    try {
      G.localStorage?.setItem?.(SK, JSON.stringify(next));
    } catch {}
    return next;
  }

  function ensureLayoutStyle(targetRoot) {
    const root = targetRoot || (typeof document !== 'undefined' ? document.head || document.documentElement : null);
    if (!root) return null;
    const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;
    const existing = typeof root.querySelector === 'function' ? root.querySelector(`style[${SA}="1"]`) : null;
    if (existing) return existing;
    const style = doc.createElement('style');
    style.setAttribute(SA, '1');
    style.textContent = [
      `.ag-lite-pop-card{width:min(332px,calc(100vw - 24px));border-radius:12px;border:1px solid var(--ag-lite-border,rgba(255,255,255,0.14));background:var(--ag-lite-bg,#18181b);color:var(--ag-lite-fg,#f4f4f5);box-shadow:0 14px 36px rgba(0,0,0,0.42);padding:12px;display:flex;flex-direction:column;gap:10px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;z-index:2147483000;overflow-y:auto;}`,
      `:host([${LIGHT_ATTR}="1"]) .ag-lite-pop-card,[${LIGHT_ATTR}="1"] .ag-lite-pop-card{background:#ffffff;color:#0f172a;border-color:rgba(15,23,42,0.16);box-shadow:0 12px 32px rgba(15,23,42,0.14);--ag-lite-surface-soft:rgba(15,23,42,0.04);--ag-lite-border:rgba(15,23,42,0.12);--ag-lite-track:rgba(15,23,42,0.10);--ag-lite-muted:#52525b;}`,
      `.ag-lite-pop-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--ag-lite-border,rgba(255,255,255,0.12));}`,
      `.ag-lite-pop-title{font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}`,
      `.ag-lite-pop-actions{display:flex;align-items:center;gap:4px;flex:0 0 auto;}`,
      `.ag-lite-icon-btn{width:24px;height:24px;border-radius:6px;border:1px solid transparent;background:transparent;color:inherit;opacity:.75;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:13px;padding:0;}`,
      `.ag-lite-icon-btn:hover{opacity:1;background:var(--ag-lite-surface-soft,rgba(128,128,128,0.12));}`,
      `.ag-lite-sec{display:flex;flex-direction:column;gap:6px;}`,
    ].join('\n');
    root.appendChild(style);
    return style;
  }

  function enhancePopover(cardEl, opts = {}) {
    if (!cardEl) return () => {};
    const doc = cardEl.ownerDocument || document;
    const t = L[resolveLang(opts.language)] || L.en;
    const header = cardEl.querySelector('.ag-lite-pop-hdr');
    if (header) {
      const titleEl = header.querySelector('.ag-lite-pop-title');
      if (titleEl && !titleEl.textContent) titleEl.textContent = t.title;
      const gearBtn = header.querySelector('[data-ag-lite-gear="1"]');
      if (gearBtn && !gearBtn.__agLiteBound) {
        gearBtn.__agLiteBound = true;
        gearBtn.title = t.settingsTip;
        gearBtn.setAttribute('aria-label', t.settingsTip);
        gearBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (typeof opts.onClose === 'function') opts.onClose();
          const settings = doc?.defaultView?.__agLiteSettings || G.__agLiteSettings;
          if (settings && typeof settings.open === 'function') {
            settings.open('telemetry');
          }
        });
      }
      const closeBtn = header.querySelector('[data-ag-lite-close="1"]');
      if (closeBtn && !closeBtn.__agLiteBound) {
        closeBtn.__agLiteBound = true;
        closeBtn.title = t.closeTip;
        closeBtn.setAttribute('aria-label', t.closeTip);
        closeBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (typeof opts.onClose === 'function') opts.onClose();
        });
      }
    }

    const order = normalizeCardOrder(opts.cardOrder || readLayout().order);
    for (const secKey of order) {
      const sec = cardEl.querySelector(`[data-ag-lite-sec="${secKey}"]`);
      if (sec) cardEl.appendChild(sec);
    }

    return () => {};
  }

  function cleanup(targetRoot) {
    if (!targetRoot || typeof targetRoot.querySelector !== 'function') return;
    const st = targetRoot.querySelector(`style[${SA}="1"]`);
    if (st && st.parentNode) st.parentNode.removeChild(st);
  }

  G.__agLiteTelemetryLayout = Object.freeze({
    SK,
    CMK,
    SA,
    DEFAULT_ORDER,
    readLayout,
    writeLayout,
    normalizeCardOrder,
    ensureLayoutStyle,
    enhancePopover,
    cleanup,
  });
})();
