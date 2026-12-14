// Native Antigravity dark/light theme & zh-CN/en language detector (zero host theme intrusion)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const THEME_ATTR = 'data-ag-lite-theme';
  const LIGHT_CLASS_RE = /(?:^|\s)(?:theme-light|light-theme|light)(?:\s|$)/i;
  const DARK_CLASS_RE = /(?:^|\s)(?:theme-dark|dark-theme|dark)(?:\s|$)/i;

  function parseColorLuminance(raw) {
    const m = String(raw || '').match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?/i);
    if (!m) return null;
    if (m[4] !== undefined && Number(m[4]) < 0.25) return null;
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    if (![r, g, b].every(Number.isFinite)) return null;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  function isDark(doc, win) {
    const d = doc || G.document || (typeof document !== 'undefined' ? document : null);
    const w = win || d?.defaultView || G;
    const de = d?.documentElement;
    const body = d?.body;

    const explicitAttr = de?.getAttribute?.('data-theme') || body?.getAttribute?.('data-theme') || '';
    if (/^light$/i.test(explicitAttr)) return false;
    if (/^dark$/i.test(explicitAttr)) return true;

    const clsAll = `${de?.getAttribute?.('class') || ''} ${body?.getAttribute?.('class') || ''}`;
    if (LIGHT_CLASS_RE.test(clsAll)) return false;
    if (DARK_CLASS_RE.test(clsAll)) return true;

    try {
      const gcs = typeof w?.getComputedStyle === 'function' ? w.getComputedStyle : (typeof getComputedStyle === 'function' ? getComputedStyle : null);
      if (gcs) {
        for (const node of [body, de]) {
          if (!node) continue;
          const bg = gcs(node)?.backgroundColor;
          const lum = parseColorLuminance(bg);
          if (lum !== null) return lum < 0.5;
        }
      }
    } catch {}

    try {
      if (typeof w?.matchMedia === 'function') {
        return !w.matchMedia('(prefers-color-scheme: light)').matches;
      }
    } catch {}
    return true;
  }

  function resolveLang(raw, doc, win) {
    let v = String(raw || '').trim();
    if (!v || v.toLowerCase() === 'auto') {
      const d = doc || G.document;
      const w = win || d?.defaultView || G;
      const nav = w?.navigator || G.navigator;
      const htmlLang = String(d?.documentElement?.lang || '').trim();
      v = htmlLang || String(nav?.languages?.[0] || nav?.language || 'en').trim();
    }
    const low = v.toLowerCase().replace(/_/g, '-');
    if (low === 'zh' || low.startsWith('zh-') || low === 'yue' || low.startsWith('yue-')) {
      return 'zh-CN';
    }
    return 'en';
  }

  function syncThemeAttr(doc, win) {
    const d = doc || G.document;
    const de = d?.documentElement;
    if (!de || typeof de.setAttribute !== 'function') return 'dark';
    const next = isDark(d, win) ? 'dark' : 'light';
    if (de.getAttribute(THEME_ATTR) !== next) {
      de.setAttribute(THEME_ATTR, next);
    }
    return next;
  }

  function watchTheme(doc, win, onChange) {
    const d = doc || G.document;
    const w = win || d?.defaultView || G;
    let last = syncThemeAttr(d, w);
    const notify = () => {
      const next = syncThemeAttr(d, w);
      if (next !== last) {
        last = next;
        try { onChange?.(next); } catch {}
      }
    };
    let mo = null;
    const MO = w?.MutationObserver || G.MutationObserver;
    if (typeof MO === 'function' && d?.documentElement) {
      try {
        mo = new MO(notify);
        mo.observe(d.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
        if (d.body) mo.observe(d.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
      } catch {}
    }
    let mq = null;
    try {
      if (typeof w?.matchMedia === 'function') {
        mq = w.matchMedia('(prefers-color-scheme: light)');
        mq.addEventListener?.('change', notify);
      }
    } catch {}
    return () => {
      try { mo?.disconnect?.(); } catch {}
      try { mq?.removeEventListener?.('change', notify); } catch {}
    };
  }

  const api = {
    THEME_ATTR,
    isDark,
    resolveLang,
    syncThemeAttr,
    watchTheme,
  };
  G.__agLiteTheme = api;
  if (typeof window !== 'undefined') window.__agLiteTheme = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
