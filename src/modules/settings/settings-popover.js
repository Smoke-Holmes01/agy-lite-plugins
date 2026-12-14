/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only)
 */
(function initAgLiteSettingsPopover() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteSettings) return;

  const TRIGGER_TESTID = 'ag-lite-settings-trigger';
  const POPOVER_ID = 'ag-lite-settings-popover';
  const TOOLBAR_SEL = '[data-testid="pane-titlebar-toolbar"]';
  const TOGGLE_BEFORE_SEL = '[data-testid="toggle-overview-panel"]';
  const CALL_FN = '__agLiteSettingCall';
  const RESOLVE_FN = '__agLiteSettingResolve';

  const I18N = {
    'zh-CN': {
      title: 'Agy Lite 插件设置',
      btnTip: 'Agy Lite 插件设置',
      close: '关闭',
      partitions: '项目分区侧边栏',
      partitionsDesc: '三层级分区（分区 -> 项目 -> 对话）与拖拽排序',
      archived: '归档对话管理',
      archivedDesc: '侧边栏按钮及归档搜索、筛选、恢复面板',
      telemetry: '上下文与配额遥测',
      telemetryDesc: '输入框下方状态条与 3 段占用明细弹层',
      quotaMode: '配额显示',
      quotaBoth: '5h + 周',
      quotaCompact: '仅 5h',
      metrics: '速度与缓存',
      effortSlider: '模型推理强度滑条',
      effortSliderDesc: '模型菜单内纯 DOM 分档滑条',
      effortMemory: '按模型记忆推理等级',
      motionLabel: '滑条手感',
      motionFast: '灵敏',
      motionQuick: '轻快',
      motionFull: '柔和',
      language: '界面语言',
      langAuto: '自动',
      langZh: '简体中文',
      langEn: 'English',
      saved: '已保存',
    },
    en: {
      title: 'Agy Lite Settings',
      btnTip: 'Agy Lite Settings',
      close: 'Close',
      partitions: 'Project Partitions',
      partitionsDesc: '3-level sidebar folders & drag-drop ordering',
      archived: 'Archived Conversations',
      archivedDesc: 'Sidebar button & archive manager modal',
      telemetry: 'Context & Quota Telemetry',
      telemetryDesc: 'Bar below composer + 3-slice usage popover',
      quotaMode: 'Quota Mode',
      quotaBoth: '5h + Weekly',
      quotaCompact: '5h Only',
      metrics: 'Metrics',
      effortSlider: 'Reasoning Effort Slider',
      effortSliderDesc: 'Pure-DOM effort slider in model selector',
      effortMemory: 'Remember per model',
      motionLabel: 'Motion',
      motionFast: 'Fast',
      motionQuick: 'Quick',
      motionFull: 'Full',
      language: 'Language',
      langAuto: 'Auto',
      langZh: '中文',
      langEn: 'English',
      saved: 'Saved',
    },
  };

  const state = {
    config: {
      language: 'auto',
      projectPartitions: true,
      archivedConversations: true,
      telemetry: true,
      telemetryQuotaMode: 'both',
      telemetryMetrics: ['tps', 'ttft', 'cache'],
      telemetryCardOrder: ['context', 'speed', 'quota', 'subagents'],
      effortSlider: true,
      effortMemory: true,
      effortMotion: 'fast',
    },
    open: false,
    focusSection: '',
    triggerEl: null,
    popHost: null,
    popShadow: null,
    observer: null,
    themeUnwatch: null,
    onDocClick: null,
    onKeyDown: null,
    onResize: null,
    inflight: new Map(),
  };

  function setupRpcBridge() {
    if (typeof G[RESOLVE_FN] !== 'function') {
      G[RESOLVE_FN] = function resolveAgLiteSetting(id, result, error) {
        const entry = state.inflight.get(id);
        if (!entry) return;
        state.inflight.delete(id);
        clearTimeout(entry.timer);
        if (error) entry.reject(new Error(String(error)));
        else entry.resolve(result);
      };
    }
  }

  function callSettingRpc(payload, timeoutMs = 6000) {
    setupRpcBridge();
    const fn = G[CALL_FN];
    if (typeof fn !== 'function') return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const timer = setTimeout(() => {
        state.inflight.delete(id);
        reject(new Error('setting rpc timeout'));
      }, timeoutMs);
      state.inflight.set(id, { resolve, reject, timer });
      try {
        fn(JSON.stringify({ id, ...(payload || {}) }));
      } catch (err) {
        clearTimeout(timer);
        state.inflight.delete(id);
        reject(err);
      }
    });
  }

  function resolveLang(doc) {
    if (G.__agLiteTheme && typeof G.__agLiteTheme.resolveLang === 'function') {
      return G.__agLiteTheme.resolveLang(state.config.language, doc, G);
    }
    if (state.config.language === 'zh-CN' || state.config.language === 'en') return state.config.language;
    const nav = String((typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
    return nav.startsWith('zh') ? 'zh-CN' : 'en';
  }

  function createTriggerIcon(doc) {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const line1 = doc.createElementNS(svgNs, 'line');
    line1.setAttribute('x1', '4'); line1.setAttribute('y1', '21'); line1.setAttribute('x2', '4'); line1.setAttribute('y2', '14');
    const line2 = doc.createElementNS(svgNs, 'line');
    line2.setAttribute('x1', '4'); line2.setAttribute('y1', '10'); line2.setAttribute('x2', '4'); line2.setAttribute('y2', '3');
    const line3 = doc.createElementNS(svgNs, 'line');
    line3.setAttribute('x1', '12'); line3.setAttribute('y1', '21'); line3.setAttribute('x2', '12'); line3.setAttribute('y2', '12');
    const line4 = doc.createElementNS(svgNs, 'line');
    line4.setAttribute('x1', '12'); line4.setAttribute('y1', '8'); line4.setAttribute('x2', '12'); line4.setAttribute('y2', '3');
    const line5 = doc.createElementNS(svgNs, 'line');
    line5.setAttribute('x1', '20'); line5.setAttribute('y1', '21'); line5.setAttribute('x2', '20'); line5.setAttribute('y2', '16');
    const line6 = doc.createElementNS(svgNs, 'line');
    line6.setAttribute('x1', '20'); line6.setAttribute('y1', '12'); line6.setAttribute('x2', '20'); line6.setAttribute('y2', '3');
    const knob1 = doc.createElementNS(svgNs, 'line');
    knob1.setAttribute('x1', '1'); knob1.setAttribute('y1', '14'); knob1.setAttribute('x2', '7'); knob1.setAttribute('y2', '14');
    const knob2 = doc.createElementNS(svgNs, 'line');
    knob2.setAttribute('x1', '9'); knob2.setAttribute('y1', '8'); knob2.setAttribute('x2', '15'); knob2.setAttribute('y2', '8');
    const knob3 = doc.createElementNS(svgNs, 'line');
    knob3.setAttribute('x1', '17'); knob3.setAttribute('y1', '16'); knob3.setAttribute('x2', '23'); knob3.setAttribute('y2', '16');

    for (const el of [line1, line2, line3, line4, line5, line6, knob1, knob2, knob3]) svg.appendChild(el);
    svg.style.pointerEvents = 'none';
    return svg;
  }

  const TRIGGER_BASE_CLASS =
    'agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 border-none h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group focus-visible:text-foreground focus-visible:bg-secondary';

  function syncTriggerAppearance(btn = state.triggerEl) {
    if (!btn) return;
    const stateCls = state.open
      ? 'bg-secondary text-foreground'
      : 'bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary';
    btn.className = `${TRIGGER_BASE_CLASS} ${stateCls}`;
    btn.setAttribute('aria-expanded', state.open ? 'true' : 'false');
  }

  function ensureTriggerMounted(doc) {
    const d = doc || document;
    const toolbar = d.querySelector?.(TOOLBAR_SEL);
    if (!toolbar) return null;
    const lang = resolveLang(d);
    const t = I18N[lang] || I18N.en;

    let btn = toolbar.querySelector(`[data-testid="${TRIGGER_TESTID}"]`) || d.querySelector(`[data-testid="${TRIGGER_TESTID}"]`);
    if (!btn) {
      btn = d.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-testid', TRIGGER_TESTID);
      btn.appendChild(createTriggerIcon(d));
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggle('');
      });
    }
    btn.style.cssText = '-webkit-app-region:no-drag;app-region:no-drag;pointer-events:auto;';
    btn.title = t.btnTip;
    btn.setAttribute('aria-label', t.btnTip);

    const beforeEl = toolbar.querySelector(TOGGLE_BEFORE_SEL);
    if (beforeEl && beforeEl.parentElement === toolbar) {
      if (btn.parentElement !== toolbar || btn.nextElementSibling !== beforeEl) {
        toolbar.insertBefore(btn, beforeEl);
      }
    } else if (btn.parentElement !== toolbar) {
      toolbar.appendChild(btn);
    }
    state.triggerEl = btn;
    syncTriggerAppearance(btn);
    return btn;
  }

  function createPopoverCss() {
    return [
      ':host{all:initial;position:fixed;z-index:2147483100;-webkit-app-region:no-drag;app-region:no-drag;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}',
      '*{box-sizing:border-box;}',
      '.ag-set-card{width:304px;max-width:calc(100vw - 24px);max-height:calc(100vh - 64px);overflow-y:auto;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:#18181b;color:#f4f4f5;box-shadow:0 16px 38px rgba(0,0,0,0.46);padding:12px;display:flex;flex-direction:column;gap:10px;font-size:12px;}',
      ':host([data-ag-lite-light="1"]) .ag-set-card{background:#ffffff;color:#0f172a;border-color:rgba(15,23,42,0.16);box-shadow:0 14px 32px rgba(15,23,42,0.14);}',
      '.ag-set-hdr{display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid rgba(128,128,128,0.18);}',
      '.ag-set-title{font-weight:600;font-size:13px;}',
      '.ag-set-close{width:24px;height:24px;border-radius:6px;border:none;background:transparent;color:inherit;opacity:0.7;cursor:pointer;font-size:13px;}',
      '.ag-set-close:hover{opacity:1;background:rgba(128,128,128,0.14);}',
      '.ag-set-row{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;border:1px solid rgba(128,128,128,0.16);background:rgba(128,128,128,0.05);}',
      '.ag-set-row.highlight{border-color:#60a5fa;background:rgba(96,165,250,0.08);}',
      '.ag-set-top{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.ag-set-lbl{font-weight:600;font-size:12px;}',
      '.ag-set-desc{font-size:10.5px;opacity:0.68;line-height:1.35;}',
      '.ag-set-switch{position:relative;width:34px;height:19px;border-radius:999px;border:1px solid rgba(128,128,128,0.3);background:rgba(128,128,128,0.22);cursor:pointer;flex:0 0 auto;padding:0;transition:background .16s ease,border-color .16s ease;}',
      '.ag-set-switch[aria-checked="true"]{background:#2563eb;border-color:#3b82f6;}',
      '.ag-set-knob{position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#ffffff;transition:transform .16s ease;}',
      '.ag-set-switch[aria-checked="true"] .ag-set-knob{transform:translateX(15px);}',
      '.ag-set-sub{display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed rgba(128,128,128,0.2);}',
      '.ag-set-subline{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;}',
      '.ag-set-chips{display:flex;flex-wrap:wrap;gap:4px;}',
      '.ag-set-chip{padding:2px 8px;border-radius:6px;border:1px solid rgba(128,128,128,0.26);background:transparent;color:inherit;font-size:11px;cursor:pointer;opacity:0.78;}',
      '.ag-set-chip.active{opacity:1;border-color:#3b82f6;background:rgba(59,130,246,0.18);font-weight:600;}',
    ].join('\n');
  }

  function applySiblingSync(cfg) {
    try {
      if (cfg?.projectPartitions === false) G.__agLitePartitions?.destroy?.();
      else if (G.__agLitePartitions && G.__agLitePartitions.getStatus?.().status !== 'destroyed') G.__agLitePartitions.sync?.(cfg);
      else G.__agLitePartitionsFactory?.mountProjectPartitions?.({ config: cfg });
    } catch {}
    try {
      if (cfg?.archivedConversations === false) G.__agLiteArchived?.destroy?.();
      else if (G.__agLiteArchived && G.__agLiteArchived.getStatus?.().status !== 'destroyed') G.__agLiteArchived.sync?.(cfg);
      else G.__agLiteArchivedFactory?.mountArchivedConversations?.({ config: cfg });
    } catch {}
    try { G.__agLiteTelemetry?.sync?.(cfg); } catch {}
    try { G.__agLiteEffortSlider?.sync?.(cfg); } catch {}
  }

  async function updatePatch(patch) {
    state.config = { ...state.config, ...(patch || {}) };
    applySiblingSync(state.config);
    renderPopover(document);
    try {
      const res = await callSettingRpc({ action: 'patch', patch });
      if (res && typeof res === 'object' && res.config) {
        state.config = { ...state.config, ...res.config };
        applySiblingSync(state.config);
        renderPopover(document);
      }
    } catch {
      // Keep optimistic state if daemon RPC unavailable in tests
    }
  }

  function renderPopover(doc) {
    if (!state.open) return;
    const d = doc || document;
    let host = state.popHost || d.getElementById(POPOVER_ID);
    if (!host) {
      host = d.createElement('div');
      host.id = POPOVER_ID;
      host.style.cssText = '-webkit-app-region:no-drag;app-region:no-drag;';
      (d.body || d.documentElement).appendChild(host);
      state.popHost = host;
    }
    const shadow = state.popShadow || host.shadowRoot || host.attachShadow({ mode: 'open' });
    state.popShadow = shadow;

    const isDark = G.__agLiteTheme?.isDark ? G.__agLiteTheme.isDark(d, G) : true;
    if (isDark) host.removeAttribute('data-ag-lite-light');
    else host.setAttribute('data-ag-lite-light', '1');

    const lang = resolveLang(d);
    const t = I18N[lang] || I18N.en;

    while (shadow.firstChild) shadow.removeChild(shadow.firstChild);
    const style = d.createElement('style');
    style.textContent = createPopoverCss();
    shadow.appendChild(style);

    const card = d.createElement('div');
    card.className = 'ag-set-card';

    const hdr = d.createElement('div');
    hdr.className = 'ag-set-hdr';
    const title = d.createElement('div');
    title.className = 'ag-set-title';
    title.textContent = t.title;
    const closeBtn = d.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ag-set-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', t.close);
    closeBtn.addEventListener('click', (ev) => { ev.stopPropagation(); close(); });
    hdr.appendChild(title);
    hdr.appendChild(closeBtn);
    card.appendChild(hdr);

    const makeSwitch = (checked, onToggle, testId) => {
      const sw = d.createElement('button');
      sw.type = 'button';
      sw.className = 'ag-set-switch';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-checked', checked ? 'true' : 'false');
      if (testId) sw.setAttribute('data-setting-key', testId);
      const knob = d.createElement('span');
      knob.className = 'ag-set-knob';
      sw.appendChild(knob);
      sw.addEventListener('click', (ev) => { ev.stopPropagation(); onToggle(!checked); });
      return sw;
    };

    const makeFeatureRow = (key, label, desc, checked, extraBuilder) => {
      const row = d.createElement('div');
      row.className = 'ag-set-row' + (state.focusSection === key ? ' highlight' : '');
      row.setAttribute('data-section', key);
      const top = d.createElement('div');
      top.className = 'ag-set-top';
      const info = d.createElement('div');
      const lbl = d.createElement('div');
      lbl.className = 'ag-set-lbl';
      lbl.textContent = label;
      const dsc = d.createElement('div');
      dsc.className = 'ag-set-desc';
      dsc.textContent = desc;
      info.appendChild(lbl);
      info.appendChild(dsc);
      top.appendChild(info);
      top.appendChild(makeSwitch(checked, (next) => updatePatch({ [key]: next }), key));
      row.appendChild(top);
      if (checked && typeof extraBuilder === 'function') {
        const sub = d.createElement('div');
        sub.className = 'ag-set-sub';
        extraBuilder(sub);
        row.appendChild(sub);
      }
      return row;
    };

    const makeSegmented = (options, current, onPick) => {
      const wrap = d.createElement('div');
      wrap.className = 'ag-set-chips';
      for (const [val, lbl] of options) {
        const btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-set-chip' + (current === val ? ' active' : '');
        btn.textContent = lbl;
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); onPick(val); });
        wrap.appendChild(btn);
      }
      return wrap;
    };

    card.appendChild(makeFeatureRow('projectPartitions', t.partitions, t.partitionsDesc, state.config.projectPartitions !== false));
    card.appendChild(makeFeatureRow('archivedConversations', t.archived, t.archivedDesc, state.config.archivedConversations !== false));

    card.appendChild(makeFeatureRow('telemetry', t.telemetry, t.telemetryDesc, state.config.telemetry !== false, (sub) => {
      const qLine = d.createElement('div');
      qLine.className = 'ag-set-subline';
      const qLbl = d.createElement('span');
      qLbl.textContent = t.quotaMode;
      qLine.appendChild(qLbl);
      qLine.appendChild(makeSegmented(
        [['both', t.quotaBoth], ['compact', t.quotaCompact]],
        state.config.telemetryQuotaMode === 'compact' ? 'compact' : 'both',
        (val) => updatePatch({ telemetryQuotaMode: val })
      ));
      sub.appendChild(qLine);

      const mLine = d.createElement('div');
      mLine.className = 'ag-set-subline';
      const mLbl = d.createElement('span');
      mLbl.textContent = t.metrics;
      const activeMetricsRaw = Array.isArray(state.config.telemetryMetrics)
        ? state.config.telemetryMetrics
        : typeof state.config.telemetryMetrics === 'string' && state.config.telemetryMetrics.trim()
        ? state.config.telemetryMetrics.split(',').map((s) => (s.trim().toLowerCase() === 'speed' ? 'tps' : s.trim().toLowerCase()))
        : ['tps', 'ttft', 'cache'];
      const mChips = d.createElement('div');
      mChips.className = 'ag-set-chips';
      const activeMetrics = new Set(activeMetricsRaw.length ? activeMetricsRaw : ['tps', 'ttft', 'cache']);
      for (const [mKey, mName] of [['tps', 'TPS'], ['ttft', 'TTFT'], ['cache', 'Cache']]) {
        const btn = d.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-set-chip' + (activeMetrics.has(mKey) ? ' active' : '');
        btn.textContent = mName;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const next = new Set(activeMetrics);
          if (next.has(mKey)) {
            if (next.size > 1) next.delete(mKey);
          } else {
            next.add(mKey);
          }
          updatePatch({ telemetryMetrics: Array.from(next).join(',') });
        });
        mChips.appendChild(btn);
      }
      mLine.appendChild(mLbl);
      mLine.appendChild(mChips);
      sub.appendChild(mLine);
    }));

    card.appendChild(makeFeatureRow('effortSlider', t.effortSlider, t.effortSliderDesc, state.config.effortSlider !== false, (sub) => {
      const memLine = d.createElement('div');
      memLine.className = 'ag-set-subline';
      const memLbl = d.createElement('span');
      memLbl.textContent = t.effortMemory;
      memLine.appendChild(memLbl);
      memLine.appendChild(makeSwitch(state.config.effortMemory !== false, (v) => updatePatch({ effortMemory: v }), 'effortMemory'));
      sub.appendChild(memLine);

      const motLine = d.createElement('div');
      motLine.className = 'ag-set-subline';
      const motLbl = d.createElement('span');
      motLbl.textContent = t.motionLabel;
      motLine.appendChild(motLbl);
      motLine.appendChild(makeSegmented(
        [['fast', t.motionFast], ['quick', t.motionQuick], ['full', t.motionFull]],
        state.config.effortMotion || 'fast',
        (val) => updatePatch({ effortMotion: val })
      ));
      sub.appendChild(motLine);
    }));

    // Language row
    const langRow = d.createElement('div');
    langRow.className = 'ag-set-row';
    const langTop = d.createElement('div');
    langTop.className = 'ag-set-subline';
    const langLbl = d.createElement('span');
    langLbl.className = 'ag-set-lbl';
    langLbl.textContent = t.language;
    langTop.appendChild(langLbl);
    langTop.appendChild(makeSegmented(
      [['auto', t.langAuto], ['zh-CN', t.langZh], ['en', t.langEn]],
      state.config.language || 'auto',
      (val) => updatePatch({ language: val })
    ));
    langRow.appendChild(langTop);
    card.appendChild(langRow);

    shadow.appendChild(card);
    positionPopover(host);
  }

  function positionPopover(host) {
    if (!host || !host.style) return;
    const vw = Math.max(320, Number(G.innerWidth) || 1000);
    const trigger = state.triggerEl;
    const rect = trigger && typeof trigger.getBoundingClientRect === 'function' ? trigger.getBoundingClientRect() : null;
    if (rect) {
      const top = Math.max(8, Math.round(rect.bottom + 8));
      const left = Math.max(12, Math.min(vw - 316, Math.round(rect.right - 304)));
      host.style.top = `${top}px`;
      host.style.left = `${left}px`;
      host.style.right = 'auto';
    } else {
      host.style.top = '48px';
      host.style.right = '16px';
      host.style.left = 'auto';
    }
  }

  function mount(doc) {
    const d = doc || document;
    setupRpcBridge();
    ensureTriggerMounted(d);

    if (!state.observer && typeof MutationObserver === 'function') {
      state.observer = new MutationObserver(() => ensureTriggerMounted(d));
      const root = d.body || d.documentElement;
      if (root) state.observer.observe(root, { childList: true, subtree: true });
    }
    if (!state.themeUnwatch && G.__agLiteTheme?.watchTheme) {
      state.themeUnwatch = G.__agLiteTheme.watchTheme(d, G, () => {
        if (state.open) renderPopover(d);
      });
    }
    if (!state.onDocClick) {
      state.onDocClick = (ev) => {
        if (!state.open) return;
        const t = ev.target;
        if (state.popHost && (t === state.popHost || state.popHost.contains(t))) return;
        if (state.triggerEl && (t === state.triggerEl || state.triggerEl.contains(t))) return;
        close();
      };
      G.addEventListener?.('click', state.onDocClick, true);
    }
    if (!state.onKeyDown) {
      state.onKeyDown = (ev) => {
        if (ev.key === 'Escape' && state.open) close();
      };
      G.addEventListener?.('keydown', state.onKeyDown, true);
    }
    if (!state.onResize) {
      state.onResize = () => {
        if (state.open && state.popHost) positionPopover(state.popHost);
      };
      G.addEventListener?.('resize', state.onResize);
    }
    return getStatus();
  }

  function open(section = '') {
    state.focusSection = String(section || '');
    state.open = true;
    mount(document);
    renderPopover(document);
    syncTriggerAppearance();
    return getStatus();
  }

  function close() {
    state.open = false;
    state.focusSection = '';
    if (state.popHost && state.popHost.parentNode) {
      state.popHost.parentNode.removeChild(state.popHost);
    }
    state.popHost = null;
    state.popShadow = null;
    syncTriggerAppearance();
    return getStatus();
  }

  function toggle(section = '') {
    return state.open ? close() : open(section);
  }

  function sync(cfg = {}) {
    state.config = { ...state.config, ...(cfg || {}) };
    mount(document);
    if (state.open) renderPopover(document);
    return getStatus();
  }

  function destroy() {
    close();
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
    if (state.themeUnwatch) { state.themeUnwatch(); state.themeUnwatch = null; }
    if (state.onDocClick) { G.removeEventListener?.('click', state.onDocClick, true); state.onDocClick = null; }
    if (state.onKeyDown) { G.removeEventListener?.('keydown', state.onKeyDown, true); state.onKeyDown = null; }
    if (state.onResize) { G.removeEventListener?.('resize', state.onResize); state.onResize = null; }
    const btn = state.triggerEl || document.querySelector?.(`[data-testid="${TRIGGER_TESTID}"]`);
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    state.triggerEl = null;
  }

  function getStatus() {
    return {
      mounted: Boolean(state.triggerEl && state.triggerEl.isConnected !== false),
      open: state.open,
      config: { ...state.config },
    };
  }

  G.__agLiteSettings = Object.freeze({
    TRIGGER_TESTID,
    POPOVER_ID,
    mount,
    open,
    close,
    toggle,
    sync,
    destroy,
    getStatus,
  });
})();
