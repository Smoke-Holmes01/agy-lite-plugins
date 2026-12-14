// AGY Lite - Project Partitions Host Bridge (React/Redux catalog, conversations & virtualizer margin)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const CHANGE_THROTTLE_MS = 160;
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const cssEsc = (s) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const isStr = (v) => typeof v === 'string';
  const isArr = Array.isArray;
  const qs = (n, s) => n?.querySelector?.(s) || null;
  const ga = (n, k) => n?.getAttribute?.(k);
  const findFiber = (node, prefix = '__reactFiber$') => {
    if (!node) return null;
    const fk = Object.keys(node).find((k) => k.startsWith(prefix) || (prefix === '__reactContainer$' && k.startsWith('__reactFiber$')));
    return fk ? node[fk] : null;
  };

  function normalizeUriKey(raw) {
    if (!isStr(raw)) return '';
    let s = raw.trim();
    if (!s) return '';
    if (/^file:\/\//i.test(s)) { s = s.replace(/^file:\/\//i, ''); try { s = decodeURIComponent(s); } catch {} if (/^\/[a-zA-Z]:/.test(s)) s = s.slice(1); }
    if (s.startsWith('\\\\?\\')) s = s.slice(4);
    const wsl = s.match(/^\/mnt\/([a-zA-Z])(?:\/(.*))?$/);
    if (wsl) { const rest = String(wsl[2] || '').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, ''); return rest ? `${wsl[1].toLowerCase()}:/${rest.toLowerCase()}` : `${wsl[1].toLowerCase()}:/`; }
    s = s.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/g, '');
    if (/^[a-zA-Z]:$/.test(s)) return `${s.toLowerCase()}/`;
    return /^[a-zA-Z]:\//.test(s) ? s.toLowerCase() : s || '/';
  }

  function parseTsMs(raw) {
    if (raw == null || raw === '') return 0;
    if (typeof raw === 'bigint' || typeof raw === 'number') { const n = Number(raw); return !Number.isFinite(n) || n <= 0 ? 0 : n < 1e11 ? Math.floor(n * 1000) : Math.floor(n); }
    if (isStr(raw)) { const s = raw.trim(); if (!s) return 0; if (/^\d+(?:\.\d+)?$/.test(s)) return parseTsMs(Number(s)); const p = Date.parse(s); return Number.isFinite(p) && p > 0 ? p : 0; }
    if (isObj(raw)) { const sec = Number(raw.seconds ?? raw.sec); if (Number.isFinite(sec) && sec > 0) { const nanos = Number(raw.nanos || 0); return Math.floor(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0)); } }
    return 0;
  }

  function isVisibleConversation(s) {
    if (!isObj(s)) return false;
    const ann = s.annotations, meta = s.trajectoryMetadata || {}, tt = s.trajectoryType;
    if (s.killed || s.archived || ann?.archived || ann?.hidden || s.forkParentConversationId) return false;
    if (meta.parentConversationId || meta.isBattleModeFork || meta.sourceMetadata?.hideFromConversationList) return false;
    return tt !== 'SIDE_QUESTION' && tt !== 'COMMIT_MESSAGE_GENERATION' && tt !== 2 && tt !== 3;
  }

  function isRunningConversation(s) {
    if (!isObj(s)) return false;
    const st = s.status;
    return st === 2 || st === 'RUNNING' || st === 'CASCADE_RUN_STATUS_RUNNING' || Boolean(s.notFullyIdle || s.hasRunningSubagents || s.hasActiveChildren);
  }

  function extractProjectCallbacksFromRow(rowEl) {
    let f = findFiber(qs(rowEl, 'button[aria-haspopup="menu"]'));
    for (let d = 0; d < 22 && f; d++, f = f.return) {
      const mp = f.memoizedProps;
      if (!mp) continue;
      let any = 0;
      const out = {};
      for (const k of ['onCopyClick', 'onSettingsClick', 'onRevealClick', 'onDeleteClick']) {
        if (k in mp) any = 1;
        out[k] = isFn(mp[k]) ? mp[k] : null;
      }
      if (any) return out;
    }
    return null;
  }

  function findSidebarVirtualizer(listEl) {
    let f = findFiber(listEl);
    for (let d = 0; d < 12 && f; d++, f = f.return) {
      const mp = f.memoizedProps;
      if (!mp || !isArr(mp.items) || (!('onToggleCollapseSection' in mp) && !('scrollMargin' in mp))) continue;
      let h = f.memoizedState;
      for (let hi = 0; hi < 64 && h; hi++, h = h.next) {
        const raw = h.memoizedState;
        const cand = isObj(raw) && isObj(raw.current) ? raw.current : raw;
        if (isObj(cand) && isFn(cand.setOptions) && isFn(cand.getMeasurements) && isFn(cand.maybeNotify) && isObj(cand.options) && 'scrollMargin' in cand.options) {
          return cand;
        }
      }
    }
    return null;
  }

  function measurePartitionMarginOffset(listEl, rootEl) {
    if (!listEl || !rootEl || rootEl.isConnected === false) return 0;
    const boxH = typeof rootEl.offsetHeight === 'number' ? rootEl.offsetHeight : (Number(rootEl.getBoundingClientRect?.().height) || 0);
    if (!(boxH > 0)) return 0;
    let canvas = rootEl.nextElementSibling || null;
    while (canvas && ga(canvas, 'data-ag-lite-owned') === '1') canvas = canvas.nextElementSibling || null;
    if (canvas && typeof canvas.offsetTop === 'number' && typeof rootEl.offsetTop === 'number' && canvas.offsetTop > rootEl.offsetTop) {
      return Math.round(canvas.offsetTop - rootEl.offsetTop);
    }
    return Math.round(boxH);
  }

  function createHostBridge({ win, doc, hostStore = null, hostServices = null, hostRouter = null, hostClient = null, onHostChange = null }) {
    let store = hostStore, services = hostServices, router = hostRouter, client = hostClient;
    let storeUnsub = null, pmsUnsub = null, disposed = false, snapInit = false;
    let lastSnap = [null, null, ''], changeTimer = 0, changePending = false, lastNotifyAt = 0;
    let patchedVirt = null, origVirtSetOptions = null, virtBaseMargin = 0, activeScrollMargin = 0;
    let observedMarginRoot = null, observedMarginList = null, marginResizeObs = null;
    let pmsWrapTarget = null, syncLocalInFlight = false, syncLocalTimer = 0, didInitLocalSync = false;
    const nativeCallbacksByProject = new Map(), missedPids = new Map(), pmsOrigs = [];
    const clrT = (id) => { if (id) clearTimeout(id); return 0; };
    const markMiss = (pid, ms) => { if (missedPids.size > 200) missedPids.clear(); missedPids.set(pid, Date.now() + ms); };
    const getSt = () => safe(() => store?.getState?.());
    const getSums = (st) => st?.trajectorySummaries?.summaries || st?.conversation?.summaries;
    const readPms = () => services?.core?.projectManagementService;
    const listSideEl = () => qs(doc, '[data-testid="conversation-list-sidebar"]');
    const getPath = () => String(win?.location?.pathname || '');
    const readSnap = () => [getSums(getSt()) || null, safe(() => readPms()?.projectsStateProvider?.getState?.()) || null, getPath()];

    function emitHostChangeThrottled(force = false) {
      if (disposed || !isFn(onHostChange)) return;
      const cur = readSnap();
      if (!force && snapInit && cur.every((v, i) => v === lastSnap[i])) return;
      lastSnap = cur; snapInit = true;
      const now = Date.now(), elapsed = lastNotifyAt > 0 ? now - lastNotifyAt : CHANGE_THROTTLE_MS;
      if (elapsed >= CHANGE_THROTTLE_MS && !changeTimer) { lastNotifyAt = now; onHostChange(); return; }
      changePending = true;
      if (!changeTimer) {
        changeTimer = setTimeout(() => { changeTimer = 0; if (disposed || !changePending) return; changePending = false; lastNotifyAt = Date.now(); onHostChange(); }, Math.max(16, CHANGE_THROTTLE_MS - Math.max(0, elapsed)));
        changeTimer?.unref?.();
      }
    }

    function applyPmsProjects(pms, liveIds, add, rem, nonLocal) {
      const rp = pms?.richProjectsProvider, cur = rp?.getState?.();
      if (!(cur instanceof Map) || !isFn(rp?.setState)) return false;
      if (liveIds && isArr(pms.localProjectIds)) pms.localProjectIds = liveIds.slice();
      const next = new Map(cur);
      let changed = false;
      for (const id of rem || []) if ((!nonLocal || !nonLocal.has(id)) && !next.get(id)?.isPlaceholder && next.delete(id)) changed = true;
      for (const p of add || []) if (isObj(p) && isStr(p.id) && p.id) { next.set(p.id, { project: p }); missedPids.delete(p.id); changed = true; }
      if (changed) rp.setState(next);
      return changed;
    }

    async function syncLocalProjects(hintPid = '') {
      if (disposed || syncLocalInFlight) return false;
      const pms = readPms(), ls = pms?.lsClient, rp = pms?.richProjectsProvider, cur = pms?.hasInitialized && rp?.getState?.();
      if (!(cur instanceof Map) || !isFn(ls?.listProjects) || !isFn(rp?.setState)) return false;
      syncLocalInFlight = true;
      try {
        const res = await ls.listProjects({});
        if (disposed || !isArr(res?.projectIds)) return false;
        const liveIds = res.projectIds.filter(isStr), liveSet = new Set(liveIds);
        const nonLocal = new Set(['cloud', 'enterprise', 'remoteControl'].flatMap((k) => pms[k + 'ProjectIds'] || []));
        if (hintPid && !liveSet.has(hintPid)) markMiss(hintPid, 300000);
        const prev = isArr(pms.localProjectIds) ? pms.localProjectIds : [];
        const toAdd = liveIds.filter((id) => !cur.get(id) || cur.get(id).isPlaceholder);
        const toRem = prev.filter((id) => !liveSet.has(id) && !nonLocal.has(id) && !cur.get(id)?.isPlaceholder);
        if (!toAdd.length && !toRem.length && prev.length === liveIds.length && prev.every((id, i) => id === liveIds[i])) return false;
        let fetched = [];
        if (toAdd.length) {
          fetched = isFn(ls.readProjects)
            ? (await ls.readProjects({ ids: toAdd }))?.projects || []
            : isFn(ls.readProject) ? (await Promise.all(toAdd.map((id) => ls.readProject({ id })))).map((r) => !r?.notFoundOnDisk && r?.project).filter(Boolean) : [];
          if (disposed) return false;
        }
        return applyPmsProjects(pms, liveIds, fetched, toRem, nonLocal);
      } catch { return false; } finally { syncLocalInFlight = false; }
    }

    function scheduleSyncLocal(delayMs = 0, hintPid = '') {
      if (disposed) return;
      syncLocalTimer = clrT(syncLocalTimer);
      if (delayMs <= 0) { void syncLocalProjects(hintPid); return; }
      syncLocalTimer = setTimeout(() => { syncLocalTimer = 0; if (!disposed) void syncLocalProjects(hintPid); }, delayMs);
      syncLocalTimer?.unref?.();
    }

    function noteMissingProject(pid) {
      if (disposed || !isStr(pid) || !pid || pid === 'outside-of-project' || pid.includes('://') || Date.now() < (missedPids.get(pid) || 0)) return;
      markMiss(pid, 15000);
      scheduleSyncLocal(80, pid);
    }

    function unbindPmsWrappers() {
      const pms = pmsWrapTarget; pmsWrapTarget = null;
      while (pmsOrigs.length) { const [k, o] = pmsOrigs.pop(); if (pms?.[k]?._agS) safe(() => { pms[k] = o; }); }
    }

    function bindSubscriptions() {
      if (disposed) return;
      if (!snapInit && (store || services)) { lastSnap = readSnap(); snapInit = true; }
      if (store && !storeUnsub && isFn(store.subscribe)) storeUnsub = store.subscribe(() => emitHostChangeThrottled(false));
      const pms = readPms();
      if (pms && !pmsUnsub && isFn(pms.onDidAnyProjectChange)) {
        const d = safe(() => pms.onDidAnyProjectChange(() => { if (!didInitLocalSync && pms.hasInitialized) { didInitLocalSync = true; scheduleSyncLocal(150); } emitHostChangeThrottled(false); }));
        pmsUnsub = isFn(d?.dispose) ? () => safe(() => d.dispose()) : isFn(d) ? d : null;
      }
      if (pms && pmsWrapTarget !== pms) {
        unbindPmsWrappers();
        pmsWrapTarget = pms;
        const wrap = (k, after) => {
          if (!isFn(pms[k])) return;
          const orig = pms[k]._agO || pms[k];
          const w = async function (...a) { const out = await orig.apply(this, a); if (!disposed) await after(a); return out; };
          w._agS = 1; w._agO = orig; pms[k] = w; pmsOrigs.push([k, orig]);
        };
        wrap('createProject', async (a) => {
          const proj = isObj(a[0]) ? a[0] : null, pid = isStr(proj?.id) ? proj.id : '', b = a[2]?.backend ?? proj?.backendType ?? 0;
          if ([2, 3, 4].includes(b)) return;
          if (!(await syncLocalProjects(pid)) && !disposed && pid && proj) {
            const lp = isArr(pms.localProjectIds) && !pms.localProjectIds.includes(pid) ? [...pms.localProjectIds, pid] : null;
            applyPmsProjects(pms, lp, [proj]);
            scheduleSyncLocal(500, pid);
          }
        });
        wrap('deleteProject', () => scheduleSyncLocal(60));
        didInitLocalSync = Boolean(pms.hasInitialized);
        scheduleSyncLocal(didInitLocalSync ? 120 : 1200);
      }
    }

    function probe() {
      if (store && services && router && client) {
        bindSubscriptions();
        return true;
      }
      const rootEl = doc?.getElementById?.('root') || doc?.body?.firstElementChild;
      const rawFiber = findFiber(rootEl, '__reactContainer$');
      const start = rawFiber?.current || rawFiber?.stateNode?.current || rawFiber;
      if (!start) {
        bindSubscriptions();
        return Boolean(store && services);
      }
      const seen = new Set(), q = [start];
      for (let i = 0; i < q.length && i < 9000; i++) {
        const f = q[i];
        if (!isObj(f) || seen.has(f)) continue;
        seen.add(f);
        const mp = f.memoizedProps, v = mp?.value;
        if (!store && v?.store?.getState) store = v.store;
        if (!services && v?.core?.projectManagementService) services = v;
        if (!router && v?.navigate && v?.state?.location) router = v;
        if (!router && mp?.router?.navigate) router = mp.router;
        if (!client && isFn(v?.updateConversationAnnotations) && (isFn(v?.deleteCascadeTrajectory) || isFn(v?.deleteSummary))) client = v;
        if (store && services && router && client) break;
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
      bindSubscriptions();
      return Boolean(store && services);
    }

    function readNativeProjectOrder() {
      const order = new Map();
      let f = findFiber(listSideEl());
      for (let d = 0; d < 10 && f; d++, f = f.return) {
        const items = f.memoizedProps?.items;
        if (isArr(items) && 'onToggleCollapseSection' in f.memoizedProps) {
          let idx = 0;
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it?.type === 'header' && isStr(it.id) && it.id.startsWith('header-')) order.set(it.id.slice(7), idx++);
          }
          return order;
        }
      }
      return order;
    }

    function readProjects() {
      probe();
      const result = [], seen = new Set();
      const provider = readPms()?.projectsStateProvider;
      const fromHostCatalog = isFn(provider?.getState);
      const list = safe(() => provider?.getState?.()) || [];
      if (isArr(list)) {
        for (const entry of list) {
          if (!isObj(entry)) continue;
          const proj = isObj(entry.project) ? entry.project : entry;
          const id = isStr(proj.id) && proj.id.trim() ? proj.id.trim() : '';
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const pathKeys = [];
          const addKey = (rawUri) => {
            const k = rawUri ? normalizeUriKey(rawUri) : '';
            if (k && !pathKeys.includes(k)) pathKeys.push(k);
          };
          addKey(proj.path || proj.rootPath || proj.uri?.fsPath || '');
          const resources = proj?.projectResources?.resources;
          if (isArr(resources)) {
            for (const res of resources) {
              const v = res?.type?.value;
              addKey(isStr(v) ? v : v?.folderUri || v?.uri || v?.path || '');
            }
          }
          result.push({ id, name: String(proj.name || proj.label || id).trim(), pathKeys, raw: proj });
        }
      }
      const nativeOrder = readNativeProjectOrder();
      if (nativeOrder.size > 0) {
        result.sort((a, b) => (nativeOrder.get(a.id) ?? 1e9) - (nativeOrder.get(b.id) ?? 1e9) || a.name.localeCompare(b.name));
      }
      return { projects: result, seenIds: seen, fromHostCatalog };
    }

    function readConversationsByProject(projects, untitledLabel) {
      probe();
      const map = new Map(), pathToProjectIds = new Map();
      for (const p of projects) {
        map.set(p.id, []);
        for (const k of p.pathKeys) {
          if (!pathToProjectIds.has(k)) pathToProjectIds.set(k, []);
          pathToProjectIds.get(k).push(p.id);
        }
      }
      const summaries = getSums(getSt()) || {};
      for (const [cid, s] of Object.entries(summaries)) {
        if (!cid || !isVisibleConversation(s)) continue;
        const matched = new Set(), directPid = s.projectId || s.trajectoryMetadata?.projectId || s.workspaceId || '';
        if (directPid) { if (map.has(directPid)) matched.add(directPid); else noteMissingProject(directPid); }
        for (const ws of isArr(s.workspaces) ? s.workspaces : []) {
          const uris = isStr(ws) ? [ws] : [ws?.workspaceFolderAbsoluteUri, ws?.gitRootAbsoluteUri, ws?.uri, ws?.path];
          for (const rawUri of uris) {
            const pids = rawUri && pathToProjectIds.get(normalizeUriKey(rawUri));
            if (pids) for (const pid of pids) matched.add(pid);
          }
        }
        if (matched.size === 0) continue;
        const ann = s.annotations;
        const item = {
          cascadeId: cid,
          title: String(ann?.title || s.summary || s.title || '').trim() || untitledLabel,
          updatedAt: parseTsMs(s.lastModifiedTime) || parseTsMs(s.updatedAt) || parseTsMs(s.createdTime) || 0,
          pinned: Boolean(ann?.pinned),
          unread: Boolean(ann?.markedAsUnread),
          conversationGroupId: String(ann?.conversationGroupId || ''),
          running: isRunningConversation(s),
        };
        for (const pid of matched) map.get(pid).push(item);
      }
      for (const arr of map.values()) arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
      return map;
    }

    function getActiveCascadeId() {
      const m = getPath().match(/\/c\/([^/?#]+)/);
      if (m && m[1]) return safe(() => decodeURIComponent(m[1])) || m[1];
      return String(ga(qs(doc, '[data-testid="conversation-row-sidebar"][data-selected="true"]'), 'data-cascade-id') || '').trim();
    }

    function navigateViaHost(routerArgs, fallbackHref) {
      probe();
      if (isFn(router?.navigate)) {
        for (const arg of routerArgs) {
          if (safe(() => router.navigate(arg)) !== undefined) return;
        }
      }
      const existing = qs(doc, `a[href="${cssEsc(fallbackHref)}"]`);
      if (existing) { existing.click(); return; }
      if (win?.history?.pushState) {
        win.history.pushState({}, '', fallbackHref);
        if (isFn(win.PopStateEvent)) win.dispatchEvent(new win.PopStateEvent('popstate'));
      }
    }

    function captureCallbacksFromRow(projectId, rowEl) {
      const cbs = extractProjectCallbacksFromRow(rowEl);
      if (cbs && projectId) nativeCallbacksByProject.set(projectId, cbs);
      return cbs;
    }

    function captureAllNativeProjectCallbacks() {
      const list = listSideEl();
      if (!list) return;
      for (const r of list.querySelectorAll('[data-sidebar-section-drop-id]')) {
        const pid = ga(r, 'data-sidebar-section-drop-id');
        if (!pid || pid === 'main-section-header' || pid === 'standalone' || !qs(r, '[data-testid="project-header"]')) continue;
        captureCallbacksFromRow(pid, r);
      }
    }

    function getNativeProjectCallbacks(projectId) {
      const row = qs(listSideEl(), `[data-sidebar-section-drop-id="${cssEsc(projectId)}"]`);
      return (row ? captureCallbacksFromRow(projectId, row) : null) || nativeCallbacksByProject.get(projectId) || null;
    }

    function findNativeConvMenuItem(cid, id, subId) {
      const row = cid && qs(doc, `[data-testid="conversation-row-sidebar"][data-cascade-id="${cssEsc(cid)}"]`);
      let f = findFiber(row);
      for (let d = 0; d < 12 && f; d++, f = f.return) {
        if (!isFn(f.memoizedProps?.items)) continue;
        const items = safe(() => f.memoizedProps.items());
        const hit = isArr(items) && items.find((it) => it && it.id === id);
        if (!hit) return null;
        return subId ? (isArr(hit.items) && hit.items.find((s) => s && s.id === subId)) || null : hit;
      }
      return null;
    }

    function tryNative(cid, id, subId) {
      const it = findNativeConvMenuItem(cid, id, subId);
      return isFn(it?.onClick) && safe(() => (it.onClick(), 1)) !== undefined;
    }

    function isConversationOpenInPane(cid) {
      if (!cid) return false;
      probe();
      const rootNode = getSt()?.multiConvoLayout?.rootNode;
      if (isObj(rootNode)) {
        const stack = [rootNode];
        while (stack.length) {
          const n = stack.pop();
          if (!isObj(n)) continue;
          if (n.type === 'pane' && n.cascadeId === cid) return true;
          const ch = n.children;
          if (isArr(ch)) stack.push(...ch);
          if (n.first) stack.push(n.first);
          if (n.second) stack.push(n.second);
        }
      }
      return getActiveCascadeId() === cid;
    }

    const navHomeIfActive = (cid) => { if (getActiveCascadeId() === cid) navigateViaHost([{ to: '/' }], '/'); };
    async function runClient(fn) { try { await fn(); return { ok: true }; } catch (err) { return { ok: false, error: err }; } }
    const dispSum = (t, p) => safe(() => store?.dispatch?.({ type: `trajectorySummaries/${t}`, payload: p }));

    async function updateAnnotations(cid, ann) {
      probe();
      const fn = client?.updateConversationAnnotations;
      if (!cid || !isFn(fn)) return { ok: false, noClient: 1 };
      const r = await runClient(() => fn.call(client, cid, ann, true));
      if (r.ok) dispSum('applyOptimisticAnnotation', { cascadeId: cid, annotations: ann });
      return r;
    }

    async function archiveConversation(cid) {
      if (!cid) return { ok: false };
      const r = await updateAnnotations(cid, { archived: true });
      if (!r.noClient) { if (r.ok) navHomeIfActive(cid); return r; }
      return tryNative(cid, 'archive') ? { ok: true, silent: true } : { ok: false };
    }

    const unarchiveConversation = (cid) => updateAnnotations(cid, { archived: false });
    const togglePinConversation = (cid, next, gid = '') =>
      updateAnnotations(cid, next && gid ? { pinned: true, conversationGroupId: '' } : { pinned: Boolean(next) });
    const setConversationUnread = (cid, unread) =>
      (!unread && tryNative(cid, 'mark-read') ? Promise.resolve({ ok: true }) : updateAnnotations(cid, { markedAsUnread: Boolean(unread) }));
    const renameConversation = (cid, raw) => { const t = String(raw || '').trim().slice(0, 200); return t ? updateAnnotations(cid, { title: t }) : Promise.resolve({ ok: false }); };

    async function stopConversation(cid) {
      if (!cid) return { ok: false };
      if (tryNative(cid, 'stop')) return { ok: true };
      probe();
      const fn = client?.cancelCascadeInvocation || client?.forceStopCascadeTree;
      return isFn(fn) ? runClient(() => fn.call(client, { conversationId: cid })) : { ok: false };
    }

    async function deleteConversation(cid) {
      probe();
      const ds = client?.deleteSummary, dt = client?.deleteCascadeTrajectory;
      if (!cid || (!isFn(ds) && !isFn(dt))) return { ok: false };
      try {
        const sq = getSums(getSt())?.[cid]?.annotations?.sideQuestionCascadeIds, sqIds = isArr(sq) ? sq.filter(Boolean) : [];
        for (const id of [cid, ...sqIds]) {
          const [rs, rt] = await Promise.allSettled([isFn(ds) ? ds.call(client, { cascadeId: id }) : null, isFn(dt) ? dt.call(client, id) : null]);
          if (id === cid && (isFn(ds) ? rs.status !== 'fulfilled' : rt.status !== 'fulfilled')) throw rs.reason || rt.reason;
        }
        dispSum('applyStreamBatch', { updates: [], deletes: [cid, ...sqIds] });
        navHomeIfActive(cid);
        return { ok: true };
      } catch (err) { return { ok: false, error: err }; }
    }

    function splitConversation(cid, mode, pid) {
      if (!cid) return { ok: false };
      if (tryNative(cid, 'split', mode === 'right' ? 'split-0' : mode === 'down' ? 'split-1' : 'split-2')) return { ok: true };
      if (mode === 'replace') {
        navigateViaHost([{ to: '/', search: pid ? { project: pid } : {} }], pid ? `/?project=${encodeURIComponent(pid)}` : '/');
        return { ok: true };
      }
      probe();
      const cs = services?.core?.commandsService;
      if ((mode === 'right' || mode === 'down') && isConversationOpenInPane(cid) && isFn(cs?.executeCommand)) {
        if (safe(() => cs.executeCommand(mode === 'right' ? 'splitConvoHorizontal' : 'splitConvoVertical')) !== undefined) return { ok: true };
      }
      return { ok: false, unsupported: true };
    }

    function copyText(text) {
      const s = String(text || '');
      if (!s) return false;
      probe();
      const cb = services?.editor?.clipboardService;
      if (isFn(cb?.writeText)) { safe(() => cb.writeText(s)); return true; }
      if (win?.navigator?.clipboard?.writeText) { win.navigator.clipboard.writeText(s).catch(() => {}); return true; }
      return false;
    }

    const notifyVirtMargin = (virt, setFn, scrollMargin) => safe(() => {
      setFn.call(virt, Object.assign({}, virt.options, { scrollMargin }));
      virt.getMeasurements?.();
      virt.maybeNotify?.();
    });

    function restoreVirtualizerMargin() {
      if (marginResizeObs) { safe(() => marginResizeObs.disconnect()); marginResizeObs = null; }
      observedMarginRoot = observedMarginList = null;
      const virt = patchedVirt, origSet = origVirtSetOptions, base = virtBaseMargin, hadOffset = activeScrollMargin !== 0;
      patchedVirt = origVirtSetOptions = null; virtBaseMargin = activeScrollMargin = 0;
      if (virt && origSet) {
        if (virt.setOptions?._agMP) virt.setOptions = origSet;
        if (hadOffset && isObj(virt.options)) notifyVirtMargin(virt, origSet, base);
      }
    }

    const badMarginTargets = (l, r) => !l || !r || r.isConnected === false;

    function applyVirtualizerScrollMargin(listEl, rootEl) {
      if (disposed) return 0;
      if (badMarginTargets(listEl, rootEl)) { restoreVirtualizerMargin(); return 0; }
      const nextMargin = measurePartitionMarginOffset(listEl, rootEl), virt = findSidebarVirtualizer(listEl);
      if (!virt) { if (patchedVirt) restoreVirtualizerMargin(); return nextMargin; }
      if (patchedVirt && patchedVirt !== virt) restoreVirtualizerMargin();
      let newlyPatched = false;
      if (!patchedVirt) {
        const curSet = virt.setOptions;
        origVirtSetOptions = isFn(curSet?._agMO) ? curSet._agMO : curSet;
        virtBaseMargin = isFn(curSet?._agMB) ? curSet._agMB() : (Number(virt.options?.scrollMargin) || 0);
        const w = function (nextOpts) {
          virtBaseMargin = Number(nextOpts?.scrollMargin) || 0;
          return origVirtSetOptions.call(this, isObj(nextOpts) ? Object.assign({}, nextOpts, { scrollMargin: virtBaseMargin + activeScrollMargin }) : nextOpts);
        };
        w._agMP = 1; w._agMO = origVirtSetOptions; w._agMB = () => virtBaseMargin;
        virt.setOptions = w; patchedVirt = virt; newlyPatched = true;
      }
      if (newlyPatched || nextMargin !== activeScrollMargin || (Number(virt.options?.scrollMargin) || 0) !== virtBaseMargin + nextMargin) {
        activeScrollMargin = nextMargin;
        notifyVirtMargin(virt, origVirtSetOptions, virtBaseMargin + activeScrollMargin);
      }
      return activeScrollMargin;
    }

    function syncScrollMargin(listEl, rootEl) {
      if (disposed) return 0;
      if (badMarginTargets(listEl, rootEl)) { restoreVirtualizerMargin(); return 0; }
      const RO = win?.ResizeObserver || G.ResizeObserver;
      if (isFn(RO)) {
        if (!marginResizeObs) marginResizeObs = new RO(() => { if (!disposed) applyVirtualizerScrollMargin(observedMarginList, observedMarginRoot); });
        if (observedMarginRoot !== rootEl) {
          if (observedMarginRoot) safe(() => marginResizeObs.unobserve(observedMarginRoot));
          observedMarginRoot = rootEl;
          safe(() => marginResizeObs.observe(rootEl));
        }
      } else {
        observedMarginRoot = rootEl;
      }
      observedMarginList = listEl;
      return applyVirtualizerScrollMargin(listEl, rootEl);
    }

    function dispose() {
      disposed = true;
      restoreVirtualizerMargin();
      changeTimer = clrT(changeTimer); syncLocalTimer = clrT(syncLocalTimer);
      changePending = false;
      unbindPmsWrappers(); missedPids.clear();
      if (storeUnsub) { safe(storeUnsub); storeUnsub = null; }
      if (pmsUnsub) { safe(pmsUnsub); pmsUnsub = null; }
      nativeCallbacksByProject.clear();
    }

    return {
      probe, readProjects, readConversationsByProject, getActiveCascadeId,
      navigateToConversation: (cascadeId) => { if (!cascadeId) return; const href = `/c/${encodeURIComponent(cascadeId)}`; navigateViaHost([{ to: '/c/$cascadeId', params: { cascadeId } }, { to: href }], href); },
      navigateToNewConversation: (projectId) => { if (!projectId) return; navigateViaHost([{ to: '/', search: { project: projectId } }], `/?project=${encodeURIComponent(projectId)}`); },
      captureCallbacksFromRow, captureAllNativeProjectCallbacks, getNativeProjectCallbacks,
      isConversationOpenInPane, archiveConversation, unarchiveConversation, togglePinConversation,
      setConversationUnread, renameConversation, stopConversation, deleteConversation,
      splitConversation, copyText, syncScrollMargin, syncLocalProjects, noteMissingProject, dispose,
    };
  }

  const FORBIDDEN_PARTITION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const hasOwn = Object.prototype.hasOwnProperty;
  const isSafeMapKey = (k) => isStr(k) && k.length > 0 && !FORBIDDEN_PARTITION_KEYS.has(k);
  const trimStr = (v, n) => (isStr(v) ? v.trim().slice(0, n) : '');
  const copySafeMap = (src, pickVal) => {
    const out = Object.create(null);
    if (!isObj(src) || isArr(src)) return out;
    let count = 0;
    for (const k of Object.keys(src)) {
      if (count >= 500) break;
      if (!hasOwn.call(src, k)) continue;
      const pid = trimStr(k, 128), val = isSafeMapKey(pid) ? pickVal(src[k]) : undefined;
      if (val === undefined) continue;
      if (!hasOwn.call(out, pid)) count += 1;
      out[pid] = val;
    }
    return out;
  };

  function normalizePartitionsState(parsed) {
    const def = { version: 1, partitions: [], projectToPartition: Object.create(null), expandedProjects: Object.create(null) };
    if (!isObj(parsed) || isArr(parsed)) return def;
    const partitions = [], validIds = new Set(), rawOrders = new Map();
    if (isArr(parsed.partitions)) {
      for (const p of parsed.partitions) {
        if (partitions.length >= 100) break;
        if (!isObj(p)) continue;
        const id = trimStr(p.id, 80), name = trimStr(p.name, 60);
        if (!id || !name || validIds.has(id)) continue;
        validIds.add(id);
        partitions.push({ id, name, collapsed: Boolean(p.collapsed) });
        if (isArr(p.projectOrder)) rawOrders.set(id, p.projectOrder);
      }
    }
    const p2p = copySafeMap(parsed.projectToPartition, (v) => { const partId = trimStr(v, 80); return validIds.has(partId) ? partId : undefined; });
    for (const part of partitions) {
      const rawOrd = rawOrders.get(part.id);
      if (!rawOrd) continue;
      const ord = [];
      for (const r of rawOrd) {
        if (ord.length >= 500) break;
        const pid = trimStr(r, 128);
        if (!isSafeMapKey(pid) || p2p[pid] !== part.id || ord.includes(pid)) continue;
        ord.push(pid);
      }
      if (ord.length) part.projectOrder = ord;
    }
    return { version: 1, partitions, projectToPartition: p2p, expandedProjects: copySafeMap(parsed.expandedProjects, (v) => (v ? true : undefined)) };
  }

  function pruneProjectOrder(state, pid) {
    for (const p of state.partitions) {
      if (!isArr(p.projectOrder)) continue;
      const next = p.projectOrder.filter((x) => x !== pid);
      if (next.length) p.projectOrder = next;
      else delete p.projectOrder;
    }
  }

  function reorderProjectInState(state, { projectId, targetPartId, targetProjectId = '', place = 'before', readProjects, getPartId, normKey, doc }) {
    const pid = normKey(projectId), tPid = normKey(targetProjectId);
    const part = state.partitions.find((p) => p.id === targetPartId);
    if (!pid || !part || (pid === tPid && getPartId(pid) === targetPartId)) return { ok: false };
    const moved = getPartId(pid) !== targetPartId;
    pruneProjectOrder(state, pid);
    if (moved) {
      const nh = qs(doc, `[data-sidebar-section-drop-id="${cssEsc(pid)}"] [data-testid="project-header"]`);
      if (ga(nh, 'aria-expanded') === 'true') state.expandedProjects[pid] = true;
      state.projectToPartition[pid] = targetPartId;
      part.collapsed = false;
    }
    const base = [], push = (id) => { if (id && id !== pid && getPartId(id) === targetPartId && !base.includes(id)) base.push(id); };
    if (isArr(part.projectOrder)) part.projectOrder.forEach(push);
    for (const p of readProjects().projects) push(p.id);
    for (const k of Object.keys(state.projectToPartition)) push(k);
    const ti = tPid ? base.indexOf(tPid) : -1;
    base.splice(ti >= 0 ? (place === 'after' ? ti + 1 : ti) : base.length, 0, pid);
    part.projectOrder = base;
    return { ok: true, moved, partName: part.name };
  }

  function bindProjectDragDrop(rootEl, { onReorder, onDragChange, closeAll } = {}) {
    if (!rootEl || rootEl._agDnd) return;
    rootEl._agDnd = 1;
    const cl = (e, s) => e.target?.closest?.(s), pd = (e) => e.preventDefault?.(), rmC = (n, ...c) => n?.classList?.remove(...c), addC = (n, c) => n?.classList?.add(c);
    let dragPid = '', dropPr = null, dropSec = null, dropPos = 'before', midPr = null, midY = null;
    const clear = () => { rmC(dropPr, 'ag-lp-db', 'ag-lp-da'); rmC(dropSec, 'ag-lp-ds'); dropPr = dropSec = midPr = midY = null; };
    const end = () => { clear(); rmC(qs(rootEl, '.ag-lp-dg'), 'ag-lp-dg'); if (dragPid) { dragPid = ''; onDragChange?.(false); } };
    const onEv = (ev, fn) => rootEl.addEventListener?.(ev, fn);
    onEv('dragstart', (e) => {
      if (cl(e, '.ag-lite-part-proj-actions,.ag-lp-cw')) { pd(e); return; }
      const pr = cl(e, '.ag-lite-part-project'), pid = ga(pr, 'data-project-id') || '';
      if (!pid) return;
      dragPid = pid; onDragChange?.(true); addC(pr, 'ag-lp-dg'); closeAll?.();
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; safe(() => e.dataTransfer.setData('text/plain', pid)); }
    });
    onEv('dragover', (e) => {
      const sec = dragPid && cl(e, '.ag-lite-part-section');
      if (!sec) return;
      pd(e);
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const pr = cl(e, '.ag-lite-part-project');
      if (pr && ga(pr, 'data-project-id') !== dragPid) {
        if (midPr !== pr) { const r = (qs(pr, '.ag-lite-part-proj-row') || pr).getBoundingClientRect?.(); midPr = pr; midY = r ? r.top + r.height / 2 : null; }
        const pos = cl(e, '.ag-lite-part-conv-list') || (midY !== null && e.clientY > midY) ? 'after' : 'before';
        if (dropPr !== pr || dropPos !== pos || dropSec) { clear(); dropPr = pr; dropPos = pos; addC(pr, pos === 'after' ? 'ag-lp-da' : 'ag-lp-db'); }
      } else if (dropSec !== sec || dropPr) { clear(); dropSec = sec; addC(sec, 'ag-lp-ds'); }
    });
    onEv('dragleave', (e) => { if (dragPid && (!e.relatedTarget || !rootEl.contains?.(e.relatedTarget))) clear(); });
    onEv('drop', (e) => {
      if (!dragPid) return;
      pd(e); e.stopPropagation?.();
      const pid = dragPid, pr = dropPr || cl(e, '.ag-lite-part-project');
      const sec = dropSec || pr?.closest?.('.ag-lite-part-section') || cl(e, '.ag-lite-part-section');
      const partId = ga(sec, 'data-part-id') || '', tPid = ga(pr, 'data-project-id') || '', pos = dropPos;
      end();
      if (partId && pid !== tPid) onReorder?.(pid, partId, tPid, pos);
    });
    onEv('dragend', end);
  }

  function buildPartitionsRenderSig({ enabled, lang, nowLabel, state, activeCid, projects, projectsByPart, convsByProject, showAllConvsFor, maxVisibleConvs, formatRelativeTime }) {
    const b = (v) => (v ? 1 : 0), parts = [b(enabled), lang, activeCid || ''];
    for (const p of state.partitions) {
      parts.push(`P:${p.id}:${p.name}:${b(p.collapsed)}`);
      if (p.collapsed) continue;
      for (const proj of projectsByPart.get(p.id) || []) {
        const exp = Boolean(state.expandedProjects && hasOwn.call(state.expandedProjects, proj.id) && state.expandedProjects[proj.id]);
        parts.push(`J:${proj.id}:${proj.name}:${b(exp)}:${b(showAllConvsFor.has(proj.id))}`);
        if (!exp) continue;
        const convs = convsByProject.get(proj.id) || [], lim = showAllConvsFor.has(proj.id) ? convs.length : Math.min(convs.length, maxVisibleConvs);
        parts.push(`N:${convs.length}`);
        for (let i = 0; i < lim; i++) {
          const c = convs[i];
          parts.push(`C:${c.cascadeId}:${c.title}:${b(c.pinned)}:${b(c.unread)}:${b(c.running)}:${c.running ? '' : formatRelativeTime(c.updatedAt, nowLabel)}`);
        }
      }
    }
    parts.push(`K:${projects.length}`);
    return parts.join('\x1f');
  }

  const hostApi = { CHANGE_THROTTLE_MS, normalizeUriKey, parseTsMs, isVisibleConversation, isRunningConversation, extractProjectCallbacksFromRow, findSidebarVirtualizer, measurePartitionMarginOffset, normalizePartitionsState, pruneProjectOrder, reorderProjectInState, bindProjectDragDrop, buildPartitionsRenderSig, createHostBridge };
  G.__agLitePartitionsHost = hostApi;
  if (typeof window !== 'undefined') window.__agLitePartitionsHost = hostApi;
  if (typeof module === 'object' && module.exports) module.exports = hostApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
