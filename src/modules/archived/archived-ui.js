// AGY Lite - Archived Conversations UI primitives, zh-CN/en i18n, icons & isolated CSS
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const NS = 'http://www.w3.org/2000/svg';
  const STYLE_ID = 'ag-lite-archived-css';

  const NO_TR_PAIRS = [
    ['translate', 'no'],
    ['data-no-translate', 'true'],
    ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'],
    ['data-ag-no-i18n', ''],
    ['data-ag-lite-owned', '1'],
  ];

  // Pure ASCII CSS, zero :has(, zero backdrop-filter, auto light/dark via native selectors
  const CSS_TEXT = [
    '.ag-lite-arch-dialog,.ag-lite-arch-confirm,.ag-lite-arch-toast{--ag-arch-bg:var(--card,#171921);--ag-arch-card:rgba(255,255,255,.032);--ag-arch-card-hv:rgba(186,210,255,.075);--ag-arch-sel:rgba(130,174,255,.12);--ag-arch-bd:var(--border,rgba(255,255,255,.11));--ag-arch-sep:rgba(214,226,255,.09);--ag-arch-sh:inset 0 1px 0 rgba(255,255,255,.10),0 24px 56px -14px rgba(0,0,0,.72);--ag-arch-inp:rgba(0,0,0,.26);--ag-arch-err:#F28B82;--ag-arch-pri:var(--primary,#669DF6);}',
    ':is(html[data-ag-lite-theme="light"],html[data-theme="light"],html:is(.light,.light-theme,.theme-light),body:is(.theme-light,.light-theme,.light)) :is(.ag-lite-arch-dialog,.ag-lite-arch-confirm,.ag-lite-arch-toast){--ag-arch-bg:var(--card,#FFFFFF);--ag-arch-card:rgba(15,23,42,.025);--ag-arch-card-hv:rgba(15,23,42,.055);--ag-arch-sel:color-mix(in srgb,var(--primary,#2563EB) 10%,transparent);--ag-arch-bd:rgba(15,23,42,.12);--ag-arch-sep:rgba(15,23,42,.085);--ag-arch-sh:0 4px 12px rgba(15,23,42,.08),0 24px 48px -12px rgba(15,23,42,.18);--ag-arch-inp:#FFFFFF;--ag-arch-err:#DC2626;--ag-arch-pri:var(--primary,#2563EB);}',
    '.ag-lite-arch-nav-wrap{display:flex;width:100%;margin-top:6px;box-sizing:border-box;pointer-events:auto;}',
    '.ag-lite-arch-backdrop{position:fixed;inset:0;z-index:2147483642;background:rgba(0,0,0,.52);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;pointer-events:auto;}',
    '.ag-lite-arch-confirm-backdrop{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;pointer-events:auto;}',
    '@keyframes ag-lite-arch-pop-in{from{opacity:0;transform:scale(.982) translateY(3px);}to{opacity:1;transform:scale(1) translateY(0);}}',
    '.ag-lite-arch-dialog{width:min(720px,100%);max-height:min(82vh,680px);display:flex;flex-direction:column;border-radius:16px;background-color:var(--ag-arch-bg);border:1px solid var(--ag-arch-bd);box-shadow:var(--ag-arch-sh);color:var(--foreground);font-family:var(--font-sans,inherit);overflow:hidden;box-sizing:border-box;pointer-events:auto;contain:layout paint style;animation:ag-lite-arch-pop-in 115ms cubic-bezier(.22,1,.36,1) both;}',
    '.ag-lite-arch-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px 12px;border-bottom:1px solid var(--ag-arch-sep);flex-shrink:0;}',
    '.ag-lite-arch-head-title-wrap{display:flex;align-items:center;gap:10px;min-width:0;}',
    '.ag-lite-arch-head-icon{width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ag-arch-pri) 14%,transparent);color:var(--ag-arch-pri);flex-shrink:0;}',
    '.ag-lite-arch-head-text{display:flex;flex-direction:column;gap:2px;min-width:0;}',
    '.ag-lite-arch-title{font-size:15px;font-weight:600;line-height:1.25;color:var(--foreground);margin:0;}',
    '.ag-lite-arch-subtitle{font-size:12px;color:var(--muted-foreground);line-height:1.25;}',
    '.ag-lite-arch-icon-btn{appearance:none;border:none;background:transparent;color:var(--muted-foreground);width:28px;height:28px;padding:0;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:background-color 120ms ease,color 120ms ease;}',
    '.ag-lite-arch-icon-btn:hover:not(:disabled){background:var(--ag-arch-card-hv);color:var(--foreground);}',
    '.ag-lite-arch-icon-btn:disabled{opacity:.42;cursor:default;}',
    '.ag-lite-arch-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 18px;border-bottom:1px solid var(--ag-arch-sep);flex-shrink:0;}',
    '.ag-lite-arch-search-box{position:relative;flex:1 1 200px;min-width:160px;display:flex;align-items:center;}',
    '.ag-lite-arch-search-ico{position:absolute;left:10px;color:var(--muted-foreground);pointer-events:none;display:inline-flex;}',
    '.ag-lite-arch-input{width:100%;height:32px;padding:0 10px 0 32px;border-radius:9px;border:1px solid var(--ag-arch-bd);background:var(--ag-arch-inp);color:var(--foreground);font-size:12.5px;font-family:inherit;outline:none;box-sizing:border-box;transition:border-color 120ms ease,box-shadow 120ms ease;}',
    '.ag-lite-arch-input:focus{border-color:var(--ag-arch-pri);box-shadow:0 0 0 2px color-mix(in srgb,var(--ag-arch-pri) 22%,transparent);}',
    '.ag-lite-arch-select{height:32px;max-width:170px;padding:0 8px;border-radius:9px;border:1px solid var(--ag-arch-bd);background:var(--ag-arch-inp);color:var(--foreground);font-size:12.5px;font-family:inherit;outline:none;cursor:pointer;box-sizing:border-box;}',
    '.ag-lite-arch-select:focus{border-color:var(--ag-arch-pri);}',
    '.ag-lite-arch-toggle-btn{appearance:none;height:32px;padding:0 10px;border-radius:9px;border:1px solid var(--ag-arch-bd);background:transparent;color:var(--secondary-foreground);font-size:12px;font-weight:500;font-family:inherit;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;transition:background-color 120ms ease,color 120ms ease,border-color 120ms ease;}',
    '.ag-lite-arch-toggle-btn:hover{background:var(--ag-arch-card-hv);color:var(--foreground);}',
    '.ag-lite-arch-toggle-btn.is-active{background:var(--ag-arch-sel);border-color:color-mix(in srgb,var(--ag-arch-pri) 42%,transparent);color:var(--ag-arch-pri);}',
    '.ag-lite-arch-subbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 18px;border-bottom:1px solid var(--ag-arch-sep);background:var(--ag-arch-card);flex-shrink:0;font-size:12px;}',
    '.ag-lite-arch-check-label{display:inline-flex;align-items:center;gap:8px;cursor:pointer;color:var(--secondary-foreground);user-select:none;}',
    '.ag-lite-arch-checkbox{width:15px;height:15px;accent-color:var(--ag-arch-pri);cursor:pointer;margin:0;flex-shrink:0;}',
    '.ag-lite-arch-bulk-actions{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;}',
    '.ag-lite-arch-btn{appearance:none;height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--ag-arch-bd);background:transparent;color:var(--secondary-foreground);font-size:12px;font-weight:500;font-family:inherit;display:inline-flex;align-items:center;gap:5px;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,border-color 120ms ease;}',
    '.ag-lite-arch-btn:hover:not(:disabled){background:var(--ag-arch-card-hv);color:var(--foreground);}',
    '.ag-lite-arch-btn:disabled{opacity:.45;cursor:default;}',
    '.ag-lite-arch-btn-primary{border-color:transparent;background:var(--ag-arch-pri);color:#FFFFFF;}',
    '.ag-lite-arch-btn-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--ag-arch-pri);color:#FFFFFF;}',
    '.ag-lite-arch-btn-danger{border-color:color-mix(in srgb,var(--ag-arch-err) 40%,transparent);color:var(--ag-arch-err);}',
    '.ag-lite-arch-btn-danger:hover:not(:disabled){background:rgba(234,67,53,.14);color:var(--ag-arch-err);}',
    '.ag-lite-arch-btn-danger-solid{border-color:transparent;background:var(--ag-arch-err);color:#FFFFFF;}',
    '.ag-lite-arch-btn-danger-solid:hover:not(:disabled){filter:brightness(1.06);background:var(--ag-arch-err);color:#FFFFFF;}',
    '.ag-lite-arch-body{flex:1 1 auto;overflow-y:auto;overscroll-behavior:contain;contain:content;padding:8px 10px 12px;display:flex;flex-direction:column;gap:4px;min-height:180px;}',
    '.ag-lite-arch-group{display:flex;flex-direction:column;gap:2px;margin-bottom:6px;}',
    '.ag-lite-arch-group-head{appearance:none;border:none;background:transparent;width:100%;padding:6px 8px;border-radius:8px;display:flex;align-items:center;gap:6px;cursor:pointer;text-align:left;font-family:inherit;font-size:12px;font-weight:600;color:var(--secondary-foreground);}',
    '.ag-lite-arch-group-head:hover{background:var(--ag-arch-card-hv);color:var(--foreground);}',
    '.ag-lite-arch-group-chev{display:inline-flex;transition:transform 140ms ease;transform:rotate(90deg);opacity:.7;}',
    '.ag-lite-arch-group[data-collapsed="1"] .ag-lite-arch-group-chev{transform:rotate(0deg);}',
    '.ag-lite-arch-group[data-collapsed="1"] .ag-lite-arch-group-list{display:none;}',
    '.ag-lite-arch-group-list{display:flex;flex-direction:column;gap:2px;padding-left:10px;}',
    '.ag-lite-arch-group-count{margin-left:auto;font-size:11px;font-weight:500;color:var(--muted-foreground);}',
    '.ag-lite-arch-row{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;contain:layout style;transition:background-color 90ms linear;box-sizing:border-box;}',
    '.ag-lite-arch-row:hover{background:var(--ag-arch-card-hv);}',
    '.ag-lite-arch-row[data-selected="1"]{background:var(--ag-arch-sel);}',
    '.ag-lite-arch-row-main{appearance:none;border:none;background:transparent;padding:0;margin:0;flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px;cursor:pointer;text-align:left;font-family:inherit;color:inherit;}',
    '.ag-lite-arch-row-title{font-size:13px;font-weight:500;line-height:1.3;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '.ag-lite-arch-row-meta{display:flex;align-items:center;gap:8px;min-width:0;font-size:11.5px;color:var(--muted-foreground);}',
    '.ag-lite-arch-proj-badge{display:inline-flex;align-items:center;gap:4px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 7px;border-radius:999px;background:var(--ag-arch-card);border:1px solid var(--ag-arch-sep);font-size:11px;color:var(--secondary-foreground);}',
    '.ag-lite-arch-time{font-variant-numeric:tabular-nums;white-space:nowrap;}',
    '.ag-lite-arch-row-actions{display:inline-flex;align-items:center;gap:4px;flex-shrink:0;}',
    '.ag-lite-arch-action-btn{appearance:none;height:26px;padding:0 8px;border-radius:7px;border:1px solid var(--ag-arch-bd);background:transparent;color:var(--secondary-foreground);font-size:11.5px;font-family:inherit;display:inline-flex;align-items:center;gap:4px;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,border-color 120ms ease;}',
    '.ag-lite-arch-action-btn:hover:not(:disabled){background:var(--ag-arch-card-hv);color:var(--foreground);}',
    '.ag-lite-arch-action-btn.is-danger:hover:not(:disabled){background:rgba(234,67,53,.13);border-color:color-mix(in srgb,var(--ag-arch-err) 40%,transparent);color:var(--ag-arch-err);}',
    '.ag-lite-arch-empty{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:44px 20px;text-align:center;color:var(--muted-foreground);}',
    '.ag-lite-arch-empty-title{font-size:14px;font-weight:500;color:var(--foreground);}',
    '.ag-lite-arch-empty-hint{font-size:12.5px;max-width:340px;line-height:1.45;}',
    '.ag-lite-arch-confirm{width:min(380px,100%);padding:18px;border-radius:14px;background-color:var(--ag-arch-bg);border:1px solid var(--ag-arch-bd);box-shadow:var(--ag-arch-sh);color:var(--foreground);font-family:var(--font-sans,inherit);display:flex;flex-direction:column;gap:10px;box-sizing:border-box;pointer-events:auto;contain:layout paint style;animation:ag-lite-arch-pop-in 110ms ease both;}',
    '.ag-lite-arch-confirm-title{font-size:14.5px;font-weight:600;color:var(--foreground);}',
    '.ag-lite-arch-confirm-msg{font-size:12.5px;line-height:1.5;color:var(--secondary-foreground);word-break:break-word;}',
    '.ag-lite-arch-confirm-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:4px;}',
    '.ag-lite-arch-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:8px 14px;border-radius:10px;background-color:var(--ag-arch-bg);border:1px solid var(--ag-arch-bd);box-shadow:var(--ag-arch-sh);color:var(--foreground);font-size:12.5px;font-family:var(--font-sans,inherit);pointer-events:none;animation:ag-lite-arch-pop-in 115ms ease both;}',
    '@media (prefers-reduced-motion:reduce){.ag-lite-arch-dialog,.ag-lite-arch-confirm,.ag-lite-arch-toast{animation:none !important;transition:none !important;}}',
  ].join('\n');

  const I18N_KEYS = [
    'btnLabel', 'modalTitle', 'countSummary', 'filteredSummary', 'searchPlaceholder',
    'allProjects', 'outsideProject', 'untitled', 'sortNewest', 'sortOldest',
    'sortProject', 'sortTitle', 'groupByProject', 'flatList', 'selectAll',
    'selectedCount', 'bulkUnarchive', 'bulkDelete', 'clearSel', 'unarchive',
    'deletePerm', 'confirmTitle', 'confirmSingleMsg', 'confirmBulkMsg', 'cancel',
    'emptyTitle', 'emptyHint', 'noMatchTitle', 'noMatchHint', 'unarchivedToast',
    'deletedToast', 'failedToast', 'closeLabel', 'now', 'minAgo', 'hrAgo', 'dayAgo',
  ];

  const I18N_PACKS = {
    'zh-CN': '已归档对话|已归档对话|共 {0} 条已归档对话|显示 {0} / {1} 条|搜索标题或项目...|全部项目|无所属项目|未命名对话|最新归档优先|最早修改优先|按项目排序|按标题排序|按项目分组|平铺列表|全选当前结果|已选 {0} 项|取消归档|永久删除|清空|取消归档|永久删除|确认永久删除？|将永久删除对话「{0}」，删除后不可恢复。|将永久删除选中的 {0} 条对话，删除后不可恢复。|取消|暂无已归档对话|你归档的对话会保留在这里，随时可打开、恢复或永久删除。|未找到匹配的已归档对话|尝试更换关键词或切换项目筛选条件。|已恢复 {0} 条对话到侧边栏|已永久删除 {0} 条对话|操作未能完成，请重试|关闭|刚刚|{0}分钟前|{0}小时前|{0}天前',
    en: 'Archived Conversations|Archived Conversations|{0} archived conversations|Showing {0} of {1}|Search title or project...|All Projects|Outside of Project|Untitled|Newest first|Oldest first|By project|By title|Group by project|Flat list|Select all visible|{0} selected|Unarchive|Delete permanently|Clear|Unarchive|Delete|Delete permanently?|"{0}" will be permanently deleted and cannot be recovered.|{0} selected conversations will be permanently deleted and cannot be recovered.|Cancel|No archived conversations|Archived conversations stay accessible here so you can reopen, restore, or permanently delete them.|No matching archived conversations|Try a different search term or project filter.|Restored {0} conversation(s) to sidebar|Permanently deleted {0} conversation(s)|Action failed, please try again|Close|just now|{0}m ago|{0}h ago|{0}d ago',
  };

  const I18N = {};
  for (const [k, raw] of Object.entries(I18N_PACKS)) {
    const arr = raw.split('|'), obj = {};
    for (let i = 0; i < I18N_KEYS.length; i++) obj[I18N_KEYS[i]] = arr[i] || '';
    I18N[k] = obj;
  }

  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const fmt = (tpl, ...args) => String(tpl || '').replace(/\{(\d+)\}/g, (_, i) => String(args[+i] ?? ''));
  const attr = (n, k, v) => (v === undefined ? n?.getAttribute?.(k) : v === null ? n?.removeAttribute?.(k) : n?.setAttribute?.(k, String(v)));
  const qs = (r, s) => r?.querySelector?.(s) || null;
  const add = (p, ...kids) => { for (const k of kids) if (k) p.appendChild(k); return p; };
  const on = (n, ev, fn, opt) => n?.addEventListener?.(ev, fn, opt);
  const stop = (e, prev = true) => { if (prev) e.preventDefault?.(); e.stopPropagation?.(); };

  function clearEl(node) {
    if (!node) return;
    if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function normalizeLang(raw, nav, doc) {
    const th = G.__agLiteTheme;
    if (th && typeof th.resolveLang === 'function') {
      return th.resolveLang(raw, doc, nav ? { navigator: nav } : null);
    }
    let v = String(raw || '').trim();
    if (!v || v.toLowerCase() === 'auto') {
      v = String(nav?.languages?.[0] || nav?.language || 'en').trim();
    }
    const s = v.toLowerCase().replace(/_/g, '-');
    return s === 'zh' || s.startsWith('zh-') || s === 'yue' || s.startsWith('yue-') ? 'zh-CN' : 'en';
  }

  function resolveNavButtonLabel(doc, cfgLang, nav) {
    const nc = qs(doc, '[data-testid="new-conversation-button"]');
    const au = qs(doc, '[data-testid="automations-button"]');
    const cu = au?.nextElementSibling || qs(doc, 'a[href="/customizations"]');
    const siblingText = [nc?.textContent, au?.textContent, cu?.textContent].filter(Boolean).join(' ');
    if (/[\u3400-\u9FFF]/.test(siblingText)) return I18N['zh-CN'].btnLabel;
    const normCfg = normalizeLang(cfgLang, nav, doc);
    return normCfg === 'zh-CN' ? I18N['zh-CN'].btnLabel : I18N.en.btnLabel;
  }

  const ICON_PATHS = {
    archive: ['M3 6H21V9H3Z', 'M5 9V19A2 2 0 0 0 7 21H17A2 2 0 0 0 19 19V9', 'M10 13H14'],
    unarchive: ['M9 14L4 9L9 4', 'M20 20V13A4 4 0 0 0 16 9H4'],
    trash: ['M3 6H21', 'M8 6V4H16V6', 'M6 6L7 20A1.5 1.5 0 0 0 8.5 21H15.5A1.5 1.5 0 0 0 17 20L18 6'],
    search: ['M11 19A8 8 0 1 0 11 3A8 8 0 0 0 11 19Z', 'M21 21L16.65 16.65'],
    close: ['M18 6L6 18', 'M6 6L18 18'],
    group: ['M12 2L2 7L12 12L22 7Z', 'M2 12L12 17L22 12', 'M2 17L12 22L22 17'],
    chevronRight: ['M9 6L15 12L9 18'],
    folder: ['M3 7.5A2 2 0 0 1 5 5.5H9.6L11.4 7.5H19A2 2 0 0 1 21 9.5V17A2 2 0 0 1 19 19H5A2 2 0 0 1 3 17Z'],
  };

  function markOwned(node) {
    if (node?.setAttribute) for (const [k, v] of NO_TR_PAIRS) attr(node, k, v);
    return node;
  }

  function el(doc, tag, cls, text, attrs) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (tag === 'button') node.type = 'button';
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) attr(node, k, v);
      }
    }
    return node;
  }

  const iconCacheByDoc = typeof WeakMap === 'function' ? new WeakMap() : null;

  function buildRawIcon(doc, name, size) {
    const svg = typeof doc.createElementNS === 'function' ? doc.createElementNS(NS, 'svg') : doc.createElement('svg');
    for (const [k, v] of [['viewBox', '0 0 24 24'], ['width', size], ['height', size], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) {
      svg.setAttribute(k, String(v));
    }
    for (const d of (ICON_PATHS[name] || [])) {
      const p = typeof doc.createElementNS === 'function' ? doc.createElementNS(NS, 'path') : doc.createElement('path');
      p.setAttribute('d', d);
      add(svg, p);
    }
    return svg;
  }

  function makeIcon(doc, name, size = 15) {
    if (!iconCacheByDoc || !doc || typeof doc !== 'object') return buildRawIcon(doc, name, size);
    let map = iconCacheByDoc.get(doc);
    if (!map) { map = new Map(); iconCacheByDoc.set(doc, map); }
    const key = `${name}:${size}`;
    let proto = map.get(key);
    if (!proto) {
      proto = buildRawIcon(doc, name, size);
      if (typeof proto.cloneNode !== 'function') return proto;
      map.set(key, proto);
    }
    return proto.cloneNode(true);
  }

  function formatRelativeTime(tsMs, t, nowMs = Date.now()) {
    if (!tsMs) return '';
    const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
    if (diffSec < 60) return t.now;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return fmt(t.minAgo, mins);
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return fmt(t.hrAgo, hrs);
    return fmt(t.dayAgo, Math.floor(hrs / 24));
  }

  function ensureStyle(doc) {
    if (!doc) return;
    G.__agLiteTheme?.syncThemeAttr?.(doc, doc.defaultView);
    let st = doc.getElementById?.(STYLE_ID);
    if (!st) {
      st = el(doc, 'style', null, CSS_TEXT, { id: STYLE_ID, 'data-ag-lite-owned': '1' });
      add(doc.head || doc.documentElement || doc.body, st);
    } else if (st.textContent !== CSS_TEXT) {
      st.textContent = CSS_TEXT;
    }
  }

  function removeStyle(doc) {
    safe(() => doc?.getElementById?.(STYLE_ID)?.remove?.());
  }

  const uiApi = {
    STYLE_ID,
    CSS_TEXT,
    I18N_KEYS,
    I18N,
    normalizeLang,
    resolveNavButtonLabel,
    safe,
    fmt,
    attr,
    qs,
    add,
    on,
    stop,
    clearEl,
    markOwned,
    el,
    makeIcon,
    formatRelativeTime,
    ensureStyle,
    removeStyle,
  };
  G.__agLiteArchivedUi = uiApi;
  if (typeof window !== 'undefined') window.__agLiteArchivedUi = uiApi;
  if (typeof module === 'object' && module.exports) module.exports = uiApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
