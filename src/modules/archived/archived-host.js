// AGY Lite - Archived Conversations Host Bridge (Redux store, project catalog, router & annotations)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const CHANGE_THROTTLE_MS = 160;
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const qs = (r, s) => r?.querySelector?.(s) || null;
  const cssEsc = (s) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const findFiber = (node) => {
    if (!node) return null;
    const fk = Object.keys(node).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$'));
    return fk ? node[fk] : null;
  };

  function normalizeUriKey(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    if (/^file:\/\//i.test(s)) {
      s = s.replace(/^file:\/\//i, '');
      try { s = decodeURIComponent(s); } catch {}
      if (/^\/[a-zA-Z]:/.test(s)) s = s.slice(1);
    }
    if (s.startsWith('\\\\?\\')) s = s.slice(4);
    const wsl = s.match(/^\/mnt\/([a-zA-Z])(?:\/(.*))?$/);
    if (wsl) {
      const rest = String(wsl[2] || '').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
      return rest ? `${wsl[1].toLowerCase()}:/${rest.toLowerCase()}` : `${wsl[1].toLowerCase()}:/`;
    }
    s = s.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/g, '');
    if (/^[a-zA-Z]:$/.test(s)) return `${s.toLowerCase()}/`;
    if (/^[a-zA-Z]:\//.test(s)) return s.toLowerCase();
    return s || '/';
  }

  function extractWorkspaceBasename(normKey) {
    if (!normKey) return '';
    const trimmed = String(normKey).replace(/\/+$/g, '');
    const parts = trimmed.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : trimmed;
  }

  function parseTsMs(raw) {
    if (raw === null || raw === undefined || raw === '') return 0;
    if (typeof raw === 'bigint' || typeof raw === 'number') {
      const n = Number(raw);
      return !Number.isFinite(n) || n <= 0 ? 0 : n < 1e11 ? Math.floor(n * 1000) : Math.floor(n);
    }
    if (typeof raw === 'string') {
      const s = raw.trim();
      if (!s) return 0;
      if (/^\d+(?:\.\d+)?$/.test(s)) return parseTsMs(Number(s));
      const p = Date.parse(s);
      return Number.isFinite(p) && p > 0 ? p : 0;
    }
    if (typeof raw === 'object') {
      const sec = Number(raw.seconds ?? raw.sec);
      if (Number.isFinite(sec) && sec > 0) {
        const nanos = Number(raw.nanos || 0);
        return Math.floor(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0));
      }
    }
    return 0;
  }

  function isArchivedConversation(s) {
    if (!s || typeof s !== 'object') return false;
    if (!s.archived && !s.annotations?.archived) return false;
    if (s.killed || s.annotations?.hidden || s.forkParentConversationId) return false;
    const meta = s.trajectoryMetadata || {};
    if (meta.parentConversationId || meta.isBattleModeFork || meta.sourceMetadata?.hideFromConversationList) return false;
    const tt = s.trajectoryType;
    return tt !== 'SIDE_QUESTION' && tt !== 'COMMIT_MESSAGE_GENERATION' && tt !== 2 && tt !== 3;
  }

  function collectProjectCatalog(services) {
    const byId = new Map();
    const pathToProject = new Map();
    const provider = services?.core?.projectManagementService?.projectsStateProvider;
    const list = safe(() => provider?.getState?.()) || [];
    if (!Array.isArray(list)) return { byId, pathToProject };
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const proj = entry.project && typeof entry.project === 'object' ? entry.project : entry;
      const id = typeof proj.id === 'string' && proj.id.trim() ? proj.id.trim() : '';
      if (!id || byId.has(id)) continue;
      const name = String(proj.name || proj.label || id).trim() || id;
      const info = { id, name };
      byId.set(id, info);
      const addUri = (rawUri) => {
        const k = rawUri ? normalizeUriKey(rawUri) : '';
        if (k && !pathToProject.has(k)) pathToProject.set(k, info);
      };
      addUri(proj.path || proj.rootPath || proj.uri?.fsPath || '');
      if (Array.isArray(proj.folderUris)) {
        for (const u of proj.folderUris) addUri(u);
      }
      const resources = proj?.projectResources?.resources;
      if (Array.isArray(resources)) {
        for (const res of resources) {
          const v = res?.type?.value;
          addUri(typeof v === 'string' ? v : v?.folderUri || v?.uri || v?.path || '');
        }
      }
    }
    return { byId, pathToProject };
  }

  function createHostBridge({ win, doc, hostStore = null, hostServices = null, hostRouter = null, hostClient = null, onHostChange = null }) {
    let store = hostStore;
    let services = hostServices;
    let router = hostRouter;
    let client = hostClient;
    let storeUnsub = null;
    let pmsUnsub = null;
    let disposed = false;
    let snapInitialized = false;
    let lastSummariesRef = null;
    let lastExternalRef = null;
    let lastProjectsRef = null;
    let changeTimer = 0;
    let changePending = false;
    let lastNotifyAt = 0;

    function getCombinedSummaries(st) {
      const local = st?.trajectorySummaries?.summaries;
      const ext = st?.trajectorySummaries?.externalSummaries;
      if (local && ext) return { ...ext, ...local };
      return local || ext || st?.conversation?.summaries || {};
    }

    function readSnapshotRefs() {
      const st = safe(() => store?.getState?.());
      const summariesRef = st?.trajectorySummaries?.summaries || st?.conversation?.summaries || null;
      const externalRef = st?.trajectorySummaries?.externalSummaries || null;
      const projectsRef = safe(() => services?.core?.projectManagementService?.projectsStateProvider?.getState?.()) || null;
      return { summariesRef, externalRef, projectsRef };
    }

    function syncSnapshotRefs() {
      const cur = readSnapshotRefs();
      lastSummariesRef = cur.summariesRef;
      lastExternalRef = cur.externalRef;
      lastProjectsRef = cur.projectsRef;
      snapInitialized = true;
    }

    function emitHostChangeThrottled() {
      if (disposed || typeof onHostChange !== 'function') return;
      const cur = readSnapshotRefs();
      if (snapInitialized && cur.summariesRef === lastSummariesRef && cur.externalRef === lastExternalRef && cur.projectsRef === lastProjectsRef) return;
      lastSummariesRef = cur.summariesRef;
      lastExternalRef = cur.externalRef;
      lastProjectsRef = cur.projectsRef;
      snapInitialized = true;
      const now = Date.now();
      const elapsed = lastNotifyAt > 0 ? now - lastNotifyAt : CHANGE_THROTTLE_MS;
      if (elapsed >= CHANGE_THROTTLE_MS && !changeTimer) {
        lastNotifyAt = now;
        onHostChange();
        return;
      }
      changePending = true;
      if (!changeTimer) {
        const waitMs = Math.max(16, CHANGE_THROTTLE_MS - Math.max(0, elapsed));
        changeTimer = setTimeout(() => {
          changeTimer = 0;
          if (disposed || !changePending) return;
          changePending = false;
          lastNotifyAt = Date.now();
          onHostChange();
        }, waitMs);
        if (changeTimer && typeof changeTimer.unref === 'function') changeTimer.unref();
      }
    }

    let watching = false;

    function unbindSubscriptions() {
      if (changeTimer) { clearTimeout(changeTimer); changeTimer = 0; }
      changePending = false;
      if (storeUnsub) { safe(storeUnsub); storeUnsub = null; }
      if (pmsUnsub) { safe(pmsUnsub); pmsUnsub = null; }
      snapInitialized = false;
    }

    function bindSubscriptions() {
      if (disposed || !watching) return;
      if (!snapInitialized && (store || services)) syncSnapshotRefs();
      if (store && !storeUnsub && typeof store.subscribe === 'function') {
        storeUnsub = store.subscribe(() => emitHostChangeThrottled());
      }
      const pms = services?.core?.projectManagementService;
      if (pms && !pmsUnsub && typeof pms.onDidAnyProjectChange === 'function') {
        const disp = safe(() => pms.onDidAnyProjectChange(() => emitHostChangeThrottled()));
        if (disp && typeof disp.dispose === 'function') pmsUnsub = () => safe(() => disp.dispose());
        else if (typeof disp === 'function') pmsUnsub = disp;
      }
    }

    function setWatching(active) {
      watching = Boolean(active) && !disposed;
      if (!watching) { unbindSubscriptions(); return; }
      probe();
      bindSubscriptions();
    }

    function probe() {
      if (store && services && router && client) {
        if (watching) bindSubscriptions();
        return true;
      }
      const rootEl = doc?.getElementById?.('root') || doc?.body?.firstElementChild;
      const rawFiber = findFiber(rootEl);
      const start = rawFiber?.current || rawFiber?.stateNode?.current || rawFiber;
      if (!start) {
        if (watching) bindSubscriptions();
        return Boolean(store);
      }
      const seen = new Set();
      const q = [start];
      for (let i = 0; i < q.length && i < 9000; i++) {
        const f = q[i];
        if (!f || typeof f !== 'object' || seen.has(f)) continue;
        seen.add(f);
        const mp = f.memoizedProps;
        if (!store && mp?.value?.store?.getState) store = mp.value.store;
        if (!services && mp?.value?.core?.projectManagementService) services = mp.value;
        if (!router && mp?.value?.navigate && mp?.value?.state?.location) router = mp.value;
        if (!router && mp?.router?.navigate) router = mp.router;
        if (!client && typeof mp?.value?.updateConversationAnnotations === 'function' && (typeof mp?.value?.deleteCascadeTrajectory === 'function' || typeof mp?.value?.deleteSummary === 'function')) client = mp.value;
        if (store && services && router && client) break;
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
      if (watching) bindSubscriptions();
      return Boolean(store);
    }

    function resolveProjectForSummary(s, catalog, standaloneLabel) {
      const directPid = s.projectId || s.trajectoryMetadata?.projectId || s.workspaceId || '';
      if (directPid && catalog.byId.has(directPid)) {
        const hit = catalog.byId.get(directPid);
        return { projectId: hit.id, projectName: hit.name };
      }
      let firstNorm = '';
      const checkUri = (rawUri) => {
        const nk = normalizeUriKey(rawUri);
        if (!nk) return null;
        if (!firstNorm) firstNorm = nk;
        return catalog.pathToProject.get(nk) || null;
      };
      for (const ws of Array.isArray(s.workspaces) ? s.workspaces : []) {
        const uris = typeof ws === 'string'
          ? [ws]
          : [ws?.workspaceFolderAbsoluteUri, ws?.gitRootAbsoluteUri, ws?.uri, ws?.path].filter(Boolean);
        for (const rawUri of uris) {
          const hit = checkUri(rawUri);
          if (hit) return { projectId: hit.id, projectName: hit.name };
        }
      }
      for (const rawUri of Array.isArray(s.trajectoryMetadata?.workspaceUris) ? s.trajectoryMetadata.workspaceUris : []) {
        const hit = checkUri(rawUri);
        if (hit) return { projectId: hit.id, projectName: hit.name };
      }
      if (firstNorm) {
        return { projectId: `ws:${firstNorm}`, projectName: extractWorkspaceBasename(firstNorm) || firstNorm };
      }
      return { projectId: '__standalone__', projectName: standaloneLabel };
    }

    function readArchivedConversations(untitledLabel = 'Untitled', standaloneLabel = 'Outside of Project') {
      probe();
      const catalog = collectProjectCatalog(services);
      const st = safe(() => store?.getState?.());
      const summaries = getCombinedSummaries(st);
      const items = [];
      const projMap = new Map();

      for (const [cid, s] of Object.entries(summaries)) {
        if (!cid || !isArchivedConversation(s)) continue;
        const proj = resolveProjectForSummary(s, catalog, standaloneLabel);
        if (!projMap.has(proj.projectId)) projMap.set(proj.projectId, { id: proj.projectId, name: proj.projectName });
        const title = String(s.annotations?.title || s.summary || s.title || '').trim() || untitledLabel;
        items.push({
          cascadeId: cid,
          title,
          updatedAt: parseTsMs(s.lastModifiedTime) || parseTsMs(s.updatedAt) || parseTsMs(s.createdTime) || 0,
          projectId: proj.projectId,
          projectName: proj.projectName,
          searchKey: `${title}\n${proj.projectName}`.toLowerCase(),
          pinned: Boolean(s.annotations?.pinned),
          stepCount: Number(s.stepCount || 0) || 0,
        });
      }

      const projects = Array.from(projMap.values()).sort((a, b) => {
        if (a.id === '__standalone__') return 1;
        if (b.id === '__standalone__') return -1;
        return a.name.localeCompare(b.name);
      });
      return { items, projects };
    }

    function getActiveCascadeId() {
      const m = String(win?.location?.pathname || '').match(/\/c\/([^/?#]+)/);
      if (m && m[1]) return safe(() => decodeURIComponent(m[1])) || m[1];
      const sel = qs(doc, '[data-testid="conversation-row-sidebar"][data-selected="true"]');
      return String(sel?.getAttribute?.('data-cascade-id') || '').trim();
    }

    function navigateViaHost(routerArgs, fallbackHref) {
      probe();
      if (router && typeof router.navigate === 'function') {
        for (const arg of routerArgs) {
          if (safe(() => (router.navigate(arg), 1)) !== undefined) return;
        }
      }
      const existing = qs(doc, `a[href="${cssEsc(fallbackHref)}"]`);
      if (existing) { existing.click(); return; }
      if (win?.history?.pushState) {
        win.history.pushState({}, '', fallbackHref);
        if (typeof win.PopStateEvent === 'function') win.dispatchEvent(new win.PopStateEvent('popstate'));
      }
    }

    function openConversation(cascadeId) {
      if (!cascadeId) return false;
      const href = `/c/${encodeURIComponent(cascadeId)}`;
      navigateViaHost([{ to: '/c/$cascadeId', params: { cascadeId } }, { to: href }], href);
      return true;
    }

    async function runBatched(ids, worker) {
      let okCount = 0;
      let failCount = 0;
      const BATCH = 8;
      for (let i = 0; i < ids.length; i += BATCH) {
        const chunk = ids.slice(i, i + BATCH);
        const settled = await Promise.allSettled(chunk.map((cid) => worker(cid)));
        for (const r of settled) {
          if (r.status === 'fulfilled') okCount++;
          else failCount++;
        }
      }
      return { okCount, failCount };
    }

    async function unarchiveConversations(cids) {
      probe();
      const ids = Array.isArray(cids) ? cids.filter(Boolean) : [];
      if (!ids.length || typeof client?.updateConversationAnnotations !== 'function') {
        return { okCount: 0, failCount: ids.length };
      }
      const summaries = getCombinedSummaries(safe(() => store?.getState?.()));
      const pms = services?.core?.projectManagementService;
      const projList = safe(() => pms?.projectsStateProvider?.getState?.()) || [];
      const unarchivedProjects = new Set();
      return runBatched(ids, async (cid) => {
        await client.updateConversationAnnotations(cid, { archived: false }, true);
        safe(() => store?.dispatch?.({
          type: 'trajectorySummaries/applyOptimisticAnnotation',
          payload: { cascadeId: cid, annotations: { archived: false } },
        }));
        const s = summaries[cid];
        const pid = s?.trajectoryMetadata?.projectId || s?.projectId || '';
        if (pid && !unarchivedProjects.has(pid) && typeof pms?.updateProject === 'function') {
          const entry = Array.isArray(projList) ? projList.find((e) => (e?.project?.id || e?.id) === pid) : null;
          const proj = entry?.project && typeof entry.project === 'object' ? entry.project : entry;
          if (proj?.archived === true) {
            unarchivedProjects.add(pid);
            safe(() => pms.updateProject({ ...proj, archived: false }));
          }
        }
      });
    }

    async function deleteConversations(cids) {
      probe();
      const ids = Array.isArray(cids) ? cids.filter(Boolean) : [];
      const hasDelSum = typeof client?.deleteSummary === 'function';
      const hasDelTraj = typeof client?.deleteCascadeTrajectory === 'function';
      if (!ids.length || (!hasDelSum && !hasDelTraj)) {
        return { okCount: 0, failCount: ids.length };
      }
      const summaries = getCombinedSummaries(safe(() => store?.getState?.()));
      const activeCid = getActiveCascadeId();
      const deletedAllIds = [];
      const res = await runBatched(ids, async (cid) => {
        const sqIds = Array.isArray(summaries[cid]?.annotations?.sideQuestionCascadeIds)
          ? summaries[cid].annotations.sideQuestionCascadeIds.filter(Boolean)
          : [];
        if (sqIds.length) {
          await Promise.allSettled(sqIds.flatMap((sid) => [
            hasDelSum ? client.deleteSummary({ cascadeId: sid }) : null,
            hasDelTraj ? client.deleteCascadeTrajectory(sid) : null,
          ].filter(Boolean)));
        }
        const [rSum, rTraj] = await Promise.allSettled([
          hasDelSum ? client.deleteSummary({ cascadeId: cid }) : Promise.resolve(),
          hasDelTraj ? client.deleteCascadeTrajectory(cid) : Promise.resolve(),
        ]);
        const ok = hasDelSum ? rSum.status === 'fulfilled' : rTraj.status === 'fulfilled';
        if (!ok) throw (hasDelSum ? rSum.reason : rTraj.reason) || new Error('delete failed');
        deletedAllIds.push(cid, ...sqIds);
      });
      if (deletedAllIds.length > 0) {
        safe(() => store?.dispatch?.({
          type: 'trajectorySummaries/applyStreamBatch',
          payload: { updates: [], deletes: deletedAllIds },
        }));
      }
      if (activeCid && ids.includes(activeCid) && res.okCount > 0) navigateViaHost([{ to: '/' }], '/');
      return res;
    }

    function dispose() {
      disposed = true;
      watching = false;
      unbindSubscriptions();
    }

    return {
      probe,
      setWatching,
      isWatching: () => Boolean(watching && storeUnsub),
      readArchivedConversations,
      openConversation,
      unarchiveConversations,
      deleteConversations,
      dispose,
    };
  }

  const hostApi = {
    normalizeUriKey,
    parseTsMs,
    isArchivedConversation,
    createHostBridge,
  };
  G.__agLiteArchivedHost = hostApi;
  if (typeof window !== 'undefined') window.__agLiteArchivedHost = hostApi;
  if (typeof module === 'object' && module.exports) module.exports = hostApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
