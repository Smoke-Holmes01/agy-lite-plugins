/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only) and ATtacK030130/antigrative-dashboard (MIT)
 */
(function initAgLiteTelemetry() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteTelemetry) return;

  const BI = 'ag-lite-ext-bar';
  const PI = 'ag-lite-telemetry-bar';
  const PA = 'data-ag-lite-telemetry-bar';
  const FA = 'data-ag-lite-fallback';
  const CALL_FN = '__agLiteMetricsCall';
  const RESOLVE_FN = '__agLiteMetricsResolve';
  const BRIDGE_KEY = '__agLiteMetricsBridge';
  const GUID_RE = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;

  const COMPOSER_FOOTER_SELECTORS = [
    '.agy-composer-footer',
    '[data-testid="input-box-bottom-toolbar"]',
  ];

  const COMPOSER_SELECTORS = [
    '[data-testid="agent-input-box"]',
    '[data-testid="composer"]',
    '[data-testid="chat-composer"]',
    '[data-testid="prompt-composer"]',
    '.composer-container',
  ];

  const ctx = {
    enabled: false,
    config: {
      telemetry: true,
      telemetryQuotaMode: 'both',
      telemetryMetrics: ['tps', 'ttft', 'cache'],
      telemetryCardOrder: ['context', 'speed', 'quota', 'subagents'],
      language: 'auto',
      quotaGroupId: '',
    },
    snapshot: null,
    lastSig: '',
    open: false,
    pollTimer: null,
    observer: null,
    themeUnwatch: null,
    historyUnhook: null,
    barHost: null,
    fbDom: null,
    popoverCtrl: null,
    inflight: false,
    onWindowClick: null,
    onKeyDown: null,
    onVisibilityChange: null,
    onCompactEvent: null,
  };

  function setupRpcBridge() {
    if (typeof G[RESOLVE_FN] !== 'function') {
      G[RESOLVE_FN] = function resolveAgLiteMetrics(id, result, error) {
        const pending = G.__agLiteMetricsInflight;
        if (!pending || !(pending instanceof Map)) return;
        const entry = pending.get(id);
        if (!entry) return;
        pending.delete(id);
        clearTimeout(entry.timer);
        if (error) entry.reject(new Error(String(error)));
        else entry.resolve(result);
      };
    }
    if (!G.__agLiteMetricsInflight) {
      G.__agLiteMetricsInflight = new Map();
    }
  }

  function callMetricsRpc(payload, timeoutMs = 8000) {
    setupRpcBridge();
    const fn = G[CALL_FN];
    if (typeof fn !== 'function') return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const id = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const timer = setTimeout(() => {
        G.__agLiteMetricsInflight.delete(id);
        reject(new Error('metrics rpc timeout'));
      }, timeoutMs);
      G.__agLiteMetricsInflight.set(id, { resolve, reject, timer });
      try {
        fn(JSON.stringify({ id, ...(payload || {}) }));
      } catch (err) {
        clearTimeout(timer);
        G.__agLiteMetricsInflight.delete(id);
        reject(err);
      }
    });
  }

  function resolveConversationId(doc) {
    const d = doc || document;
    const sq = G.__agLiteSideQuestionCid;
    if (sq && ctx.barHost) {
      const sqCid = sq.resolveSideCascadeId(ctx.barHost);
      if (sqCid) return sqCid;
    }
    const anchor = ctx.barHost?.parentElement || ctx.barHost;
    for (let el = anchor; el && el.nodeType === 1; el = el.parentElement) {
      const attr = el.getAttribute?.('data-cascade-id') || el.getAttribute?.('data-conversation-id') || '';
      const m = GUID_RE.exec(attr);
      if (m) return m[1].toLowerCase();
    }
    const viewNodes = d.querySelectorAll?.('[data-testid="conversation-view"], [data-cascade-id], [data-conversation-id]') || [];
    for (let i = 0; i < viewNodes.length; i += 1) {
      const el = viewNodes[i];
      if (!el || el.closest?.('[data-testid="conversation-list-sidebar"]') || (sq && sq.isSidePanelNode(el))) continue;
      const attr = el.getAttribute?.('data-cascade-id') || el.getAttribute?.('data-conversation-id') || '';
      const m = GUID_RE.exec(attr);
      if (m) return m[1].toLowerCase();
    }
    try {
      const href = String(G.location?.href || '');
      const pathMatch = /\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i.exec(href);
      if (pathMatch) return pathMatch[1].toLowerCase();
      const paramMatch = /[?&](?:conversationId|cascadeId)=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i.exec(href);
      if (paramMatch) return paramMatch[1].toLowerCase();
    } catch {}
    return '';
  }

  function findComposerHost(doc) {
    const d = doc || document;
    const sq = G.__agLiteSideQuestionCid;
    for (const sel of COMPOSER_FOOTER_SELECTORS) {
      const matches = d.querySelectorAll(sel);
      for (let i = 0; i < matches.length; i++) {
        const el = matches[i];
        if (!el || (sq && sq.isSidePanelNode(el))) continue;
        return { el, insideFooter: true };
      }
    }
    for (const sel of COMPOSER_SELECTORS) {
      const matches = d.querySelectorAll(sel);
      for (let i = 0; i < matches.length; i++) {
        const el = matches[i];
        if (!el || (sq && sq.isSidePanelNode(el))) continue;
        return { el, insideFooter: false };
      }
    }
    const editable = d.querySelector('[role="textbox"][contenteditable="true"], textarea[data-testid*="prompt"], textarea[aria-label*="Ask"], textarea');
    if (editable && !(sq && sq.isSidePanelNode(editable))) {
      const box = editable.closest('[data-testid="agent-input-box"], form') || editable.parentElement || null;
      return box ? { el: box, insideFooter: false } : null;
    }
    return null;
  }

  function ensureBarMounted(doc) {
    if (!ctx.enabled) return null;
    const d = doc || document;
    const skin = G.__agLiteTelemetrySkin;
    const anchor = findComposerHost(d);
    if (!anchor || !anchor.el) return null;
    const composer = anchor.el;

    let host = d.getElementById(BI);
    if (!host) {
      host = d.createElement('div');
      host.id = BI;
      host.setAttribute(FA, '1');
      host.style.cssText = 'display:inline-flex;align-items:center;justify-content:flex-start;padding:2px 4px;max-width:100%;';
      const shadow = host.attachShadow({ mode: 'open' });
      const style = d.createElement('style');
      style.textContent = skin?.SHADOW_CSS || '';
      shadow.appendChild(style);
      const fbDom = skin ? skin.createFallbackDom(d) : null;
      if (fbDom) {
        fbDom.wrap.addEventListener('click', (ev) => {
          ev.stopPropagation();
          togglePopover(d);
        });
        shadow.appendChild(fbDom.wrap);
        ctx.fbDom = fbDom;
      }
    }

    if (anchor.insideFooter) {
      const kids = composer.children || [];
      if (kids.length >= 2 && typeof composer.insertBefore === 'function') {
        const last = kids[kids.length - 1];
        if (host.parentElement !== composer || host.nextElementSibling !== last) {
          composer.insertBefore(host, last);
        }
      } else if (host.parentElement !== composer) {
        composer.appendChild(host);
      }
    } else {
      const parent = composer.parentElement;
      if (parent) {
        if (host.parentElement !== parent || composer.nextElementSibling !== host) {
          parent.insertBefore(host, composer.nextSibling);
        }
      } else if (host.parentElement !== composer) {
        composer.appendChild(host);
      }
    }

    ctx.barHost = host;
    if (skin) {
      skin.syncHostSkin(host, d, G);
      skin.paintFallbackDom(ctx.fbDom, { snapshot: ctx.snapshot }, ctx.config);
    }
    return host;
  }

  function renderPopover(doc) {
    const d = doc || document;
    if (!ctx.open || !ctx.enabled) return;
    const bridge = G.__agLiteTelemetryBridge;
    if (!bridge) return;
    if (!ctx.popoverCtrl) {
      ctx.popoverCtrl = bridge.mountPopoverBridge(d, {
        state: { snapshot: ctx.snapshot },
        config: ctx.config,
        quotaGroupId: ctx.config.quotaGroupId,
        onRefresh: () => refresh({ force: true }),
        onCompact: () => triggerCompact(d),
        onQuotaGroupSelect: (gid) => {
          ctx.config.quotaGroupId = gid;
        },
        onCacheModeChange: () => {
          if (ctx.barHost && ctx.fbDom && G.__agLiteTelemetrySkin) {
            G.__agLiteTelemetrySkin.paintFallbackDom(ctx.fbDom, { snapshot: ctx.snapshot }, ctx.config);
          }
        },
        onClose: () => closePopover(d),
      });
    } else {
      ctx.popoverCtrl.update({ snapshot: ctx.snapshot }, ctx.config);
    }
    if (ctx.barHost && ctx.popoverCtrl?.position) {
      ctx.popoverCtrl.position(ctx.barHost);
    }
  }

  function openPopover(doc) {
    if (!ctx.enabled) return;
    ctx.open = true;
    renderPopover(doc);
    refresh({ freshContext: true });
  }

  function closePopover(doc) {
    ctx.open = false;
    if (ctx.popoverCtrl) {
      ctx.popoverCtrl.destroy();
      ctx.popoverCtrl = null;
    } else {
      G.__agLiteTelemetryBridge?.unmountPopoverBridge?.(doc);
    }
  }

  function togglePopover(doc) {
    if (ctx.open) closePopover(doc);
    else openPopover(doc);
  }

  function triggerCompact(doc) {
    const d = doc || document;
    const box = d.querySelector('[role="textbox"][contenteditable="true"], textarea[data-testid*="prompt"], textarea');
    if (box) {
      try {
        box.focus();
        if (box.tagName === 'TEXTAREA') {
          box.value = '/compact';
        } else {
          box.textContent = '/compact';
        }
        const InputEv = G.InputEvent || Event;
        box.dispatchEvent(new InputEv('input', { bubbles: true, data: '/compact', inputType: 'insertText' }));
      } catch {}
    }
    closePopover(d);
  }

  async function refresh(opts = {}) {
    if (!ctx.enabled || ctx.inflight) return ctx.snapshot;
    if (typeof G[CALL_FN] !== 'function') return ctx.snapshot;
    ctx.inflight = true;
    try {
      const cid = resolveConversationId(document);
      const res = await callMetricsRpc({
        action: 'snapshot',
        ...(cid ? { conversationId: cid } : {}),
        ...(ctx.lastSig && !opts.force ? { lastSig: ctx.lastSig } : {}),
        ...(opts.force ? { force: true } : {}),
        ...(opts.freshContext ? { freshContext: true } : {}),
        includeConversations: false,
      });
      if (res && typeof res === 'object') {
        if (res.sig) ctx.lastSig = res.sig;
        if (res.unchanged !== true) {
          ctx.snapshot = res;
          G.__agLiteMetricsLast = res;
        }
      }
      if (ctx.barHost && ctx.fbDom && G.__agLiteTelemetrySkin) {
        G.__agLiteTelemetrySkin.paintFallbackDom(ctx.fbDom, { snapshot: ctx.snapshot }, ctx.config);
      }
      if (ctx.open && ctx.popoverCtrl) {
        ctx.popoverCtrl.update({ snapshot: ctx.snapshot }, ctx.config);
      }
    } catch {
      // Preserve last valid snapshot on transient RPC errors
    } finally {
      ctx.inflight = false;
    }
    return ctx.snapshot;
  }

  function startPoll() {
    if (ctx.pollTimer) clearInterval(ctx.pollTimer);
    ctx.pollTimer = setInterval(() => {
      if (!ctx.enabled || document.hidden) return;
      ensureBarMounted(document);
      refresh();
    }, 5000);
  }

  function installObservers() {
    const d = document;
    if (!ctx.observer && typeof MutationObserver === 'function') {
      ctx.observer = new MutationObserver(() => {
        if (!ctx.enabled) return;
        ensureBarMounted(d);
      });
      const root = d.body || d.documentElement;
      if (root) ctx.observer.observe(root, { childList: true, subtree: true });
    }
    if (!ctx.themeUnwatch && G.__agLiteTheme?.watchTheme) {
      ctx.themeUnwatch = G.__agLiteTheme.watchTheme(d, G, () => {
        const skin = G.__agLiteTelemetrySkin;
        if (skin && ctx.barHost) {
          skin.syncHostSkin(ctx.barHost, d, G);
          skin.paintFallbackDom(ctx.fbDom, { snapshot: ctx.snapshot }, ctx.config);
        }
        if (ctx.open && ctx.popoverCtrl) {
          ctx.popoverCtrl.update({ snapshot: ctx.snapshot }, ctx.config);
        }
      });
    }
    if (!ctx.historyUnhook && G.__agLiteTelemetrySkin?.hookHistory) {
      ctx.historyUnhook = G.__agLiteTelemetrySkin.hookHistory(G, () => {
        ctx.lastSig = '';
        refresh({ freshContext: true });
      });
    }
    if (!ctx.onWindowClick) {
      ctx.onWindowClick = (ev) => {
        if (!ctx.open) return;
        const target = ev.target;
        const popHost = d.getElementById(PI);
        if (popHost && (target === popHost || popHost.contains(target))) return;
        if (ctx.barHost && (target === ctx.barHost || ctx.barHost.contains(target))) return;
        closePopover(d);
      };
      G.addEventListener?.('click', ctx.onWindowClick, true);
    }
    if (!ctx.onKeyDown) {
      ctx.onKeyDown = (ev) => {
        if (ev.key === 'Escape' && ctx.open) closePopover(d);
      };
      G.addEventListener?.('keydown', ctx.onKeyDown, true);
    }
    if (!ctx.onVisibilityChange) {
      ctx.onVisibilityChange = () => {
        if (!d.hidden && ctx.enabled) refresh();
      };
      d.addEventListener?.('visibilitychange', ctx.onVisibilityChange);
    }
    if (!ctx.onCompactEvent) {
      ctx.onCompactEvent = () => triggerCompact(d);
      G.addEventListener?.('ag-lite:compact', ctx.onCompactEvent);
    }
  }

  function destroy() {
    ctx.enabled = false;
    closePopover(document);
    if (ctx.pollTimer) { clearInterval(ctx.pollTimer); ctx.pollTimer = null; }
    if (ctx.observer) { ctx.observer.disconnect(); ctx.observer = null; }
    if (ctx.themeUnwatch) { ctx.themeUnwatch(); ctx.themeUnwatch = null; }
    if (ctx.historyUnhook) { ctx.historyUnhook(); ctx.historyUnhook = null; }
    if (ctx.onWindowClick) { G.removeEventListener?.('click', ctx.onWindowClick, true); ctx.onWindowClick = null; }
    if (ctx.onKeyDown) { G.removeEventListener?.('keydown', ctx.onKeyDown, true); ctx.onKeyDown = null; }
    if (ctx.onVisibilityChange) { document.removeEventListener?.('visibilitychange', ctx.onVisibilityChange); ctx.onVisibilityChange = null; }
    if (ctx.onCompactEvent) { G.removeEventListener?.('ag-lite:compact', ctx.onCompactEvent); ctx.onCompactEvent = null; }
    const existingBar = document.getElementById(BI);
    if (existingBar && existingBar.parentNode) existingBar.parentNode.removeChild(existingBar);
    ctx.barHost = null;
    ctx.fbDom = null;
  }

  function sync(cfg = {}) {
    ctx.config = {
      ...ctx.config,
      telemetry: cfg.telemetry !== false,
      telemetryQuotaMode: cfg.telemetryQuotaMode === 'both' ? 'both' : 'compact',
      telemetryMetrics: cfg.telemetryMetrics !== undefined ? cfg.telemetryMetrics : ctx.config.telemetryMetrics,
      telemetryCardOrder: cfg.telemetryCardOrder !== undefined ? cfg.telemetryCardOrder : ctx.config.telemetryCardOrder,
      language: cfg.language || ctx.config.language || 'auto',
    };
    if (!ctx.config.telemetry) {
      destroy();
      return { mounted: false, enabled: false };
    }
    ctx.enabled = true;
    setupRpcBridge();
    ensureBarMounted(document);
    installObservers();
    startPoll();
    if (ctx.open && ctx.popoverCtrl) {
      ctx.popoverCtrl.update({ snapshot: ctx.snapshot }, ctx.config);
    }
    refresh();
    return { mounted: Boolean(ctx.barHost), enabled: true };
  }

  function getState() {
    return {
      enabled: ctx.enabled,
      mounted: Boolean(ctx.barHost && document.getElementById(BI)),
      open: ctx.open,
      hasSnapshot: Boolean(ctx.snapshot),
      config: { ...ctx.config },
    };
  }

  G[BRIDGE_KEY] = { refresh, triggerCompact };
  G.__agLiteTelemetry = Object.freeze({
    BI,
    PI,
    PA,
    FA,
    sync,
    refresh,
    openPopover,
    closePopover,
    togglePopover,
    triggerCompact,
    destroy,
    getState,
  });
})();
