/*
 * Copyright (C) 2026 Agy Lite Plugins Contributors
 * Derived from RMvdesi / Obsidian Prism (GPL-3.0-only)
 */
(function initAgLiteSideQuestionCid() {
  'use strict';

  const G = typeof globalThis !== 'undefined' ? globalThis : window;
  if (G.__agLiteSideQuestionCid) return;

  const GUID_RE = /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;
  const SIDE_CONTAINER_SEL = [
    '[data-testid*="side-panel"]',
    '[data-testid*="side-chat"]',
    '[data-testid*="side-question"]',
    '[class*="side-panel"]',
    '[class*="sideQuestion"]',
  ].join(',');
  const STORE_CACHE_KEY = '__agLiteSqStoreRef';

  function isSidePanelNode(node) {
    if (!node || typeof node.closest !== 'function') return false;
    try {
      return Boolean(node.closest(SIDE_CONTAINER_SEL));
    } catch {
      return false;
    }
  }

  function readGuidFromDomAttr(node) {
    let cur = node;
    let steps = 0;
    while (cur && steps < 12) {
      if (typeof cur.getAttribute === 'function') {
        for (const attr of ['data-cascade-id', 'data-conversation-id', 'data-session-id', 'href']) {
          const val = cur.getAttribute(attr);
          if (val) {
            const m = GUID_RE.exec(val);
            if (m) return m[1].toLowerCase();
          }
        }
      }
      cur = cur.parentElement;
      steps++;
    }
    return '';
  }

  function findFiberKey(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) {
        return obj[keys[i]];
      }
    }
    return null;
  }

  function extractGuidFromObject(val, depth) {
    if (!val || depth > 3) return '';
    if (typeof val === 'string') {
      const m = GUID_RE.exec(val);
      return m ? m[1].toLowerCase() : '';
    }
    if (typeof val !== 'object') return '';
    for (const k of ['cascadeId', 'conversationId', 'sessionId', 'activeCascadeId', 'id']) {
      if (typeof val[k] === 'string') {
        const m = GUID_RE.exec(val[k]);
        if (m) return m[1].toLowerCase();
      }
    }
    return '';
  }

  function resolveFromFiber(node) {
    let fiber = findFiberKey(node);
    let hops = 0;
    while (fiber && hops < 24) {
      const props = fiber.memoizedProps;
      const fromProps = extractGuidFromObject(props, 0);
      if (fromProps) return fromProps;
      const state = fiber.memoizedState;
      const fromState = extractGuidFromObject(state, 0);
      if (fromState) return fromState;
      fiber = fiber.return;
      hops++;
    }
    return '';
  }

  function resolveFromCachedStore() {
    try {
      const box = G[STORE_CACHE_KEY] || G.__agLiteStoreRef;
      const store = box && typeof box.deref === 'function' ? box.deref() : box?.r?.deref?.() || box;
      if (!store || typeof store !== 'object') return '';
      return extractGuidFromObject(store, 0);
    } catch {
      return '';
    }
  }

  function resolveSideCascadeId(node) {
    if (!node) return '';
    const fromAttr = readGuidFromDomAttr(node);
    if (fromAttr) return fromAttr;
    const fromFiber = resolveFromFiber(node);
    if (fromFiber) return fromFiber;
    if (isSidePanelNode(node)) {
      const fromStore = resolveFromCachedStore();
      if (fromStore) return fromStore;
    }
    return '';
  }

  G.__agLiteSideQuestionCid = Object.freeze({
    SIDE_CONTAINER_SEL,
    STORE_CACHE_KEY,
    isSidePanelNode,
    resolveSideCascadeId,
  });
})();
