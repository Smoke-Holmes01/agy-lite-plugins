// AGY Lite - Archived Conversations Sidebar Button & Modal Controller
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const BTN_CLASS =
    'agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 flex-grow w-full justify-start select-none font-normal min-w-0 gap-1.5 px-2 rounded-lg py-1.5 bg-transparent text-secondary-foreground hover:bg-sidebar-muted hover:text-foreground';

  function createArchivedConversationsController(opts = {}) {
    const win = opts.win || opts.root || G;
    const doc = opts.doc || win?.document || G.document;
    const config = opts.config || null;
    const hostDeps = opts.hostDeps || null;
    const UI = G.__agLiteArchivedUi || (typeof window !== 'undefined' && window.__agLiteArchivedUi) || (typeof require === 'function' ? require('./archived-ui.js') : null);
    const HOST = G.__agLiteArchivedHost || (typeof window !== 'undefined' && window.__agLiteArchivedHost) || (typeof require === 'function' ? require('./archived-host.js') : null);
    if (!UI || !HOST || !doc) return null;

    const { safe, fmt, attr, qs, add, on, stop, clearEl, markOwned, el, makeIcon, formatRelativeTime } = UI;

    let destroyed = false;
    let enabled = !(config?.archivedConversations === 'off' || config?.archivedConversations === false);
    let rawLang = config?.language || 'auto';
    let currentLang = UI.normalizeLang(rawLang, win?.navigator, doc);
    const getT = () => UI.I18N[currentLang] || UI.I18N.en;

    const state = {
      open: false, query: '', projectFilter: 'all', sortBy: 'newest', grouped: false,
      collapsedGroups: new Set(), selectedIds: new Set(), busy: false, confirmIds: null, confirmTitleText: '',
    };

    let cachedData = { items: [], projects: [] }, visibleCache = [];
    const itemById = new Map();
    let navColEl = null, navWrapEl = null, navBtnEl = null, navLabelEl = null;
    let backdropEl = null, subtitleEl = null, searchInputEl = null, projectSelectEl = null, sortSelectEl = null;
    let groupBtnEl = null, groupBtnLabelEl = null, subbarEl = null, selectAllInputEl = null, selectAllLabelEl = null;
    let bulkWrapEl = null, selectedCountEl = null, bulkUnarchiveBtn = null, bulkDeleteBtn = null, bulkClearBtn = null;
    let bodyEl = null, titleTextEl = null, closeModalBtn = null, confirmBackdropEl = null, toastEl = null;
    let toastTimer = 0, observer = null, obsTimer = 0, warmIdleId = 0, searchRaf = 0, keyHandler = null, stopThemeWatch = null;
    let lastNavLangSig = '', lastProjectOptsSig = '', lastSortOptsLang = '';

    const host = HOST.createHostBridge({
      win, doc, ...(hostDeps || {}),
      onHostChange: () => { if (!destroyed && state.open) refreshDataAndView(); },
    });

    function findUpByAttr(node, stopNode, attrName) {
      for (let cur = node; cur && cur !== stopNode; cur = cur.parentElement) {
        const val = attr(cur, attrName);
        if (val) return { node: cur, val };
      }
      return null;
    }

    function cancelSearchRaf() {
      if (!searchRaf) return;
      const id = searchRaf; searchRaf = 0;
      safe(() => win?.cancelAnimationFrame?.(id));
    }

    function clearToast() {
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
      if (toastEl) { safe(() => toastEl.remove()); toastEl = null; }
    }

    function showToast(text) {
      clearToast();
      if (destroyed || !doc.body) return;
      toastEl = markOwned(el(doc, 'div', 'ag-lite-arch-toast', text, { role: 'status', 'data-ag-lite-arch-owned': '1' }));
      add(doc.body, toastEl);
      toastTimer = setTimeout(() => { toastTimer = 0; if (toastEl) { safe(() => toastEl.remove()); toastEl = null; } }, 2400);
      if (toastTimer && typeof toastTimer.unref === 'function') toastTimer.unref();
    }

    function closeConfirm() {
      state.confirmIds = null; state.confirmTitleText = '';
      if (confirmBackdropEl) { safe(() => confirmBackdropEl.remove()); confirmBackdropEl = null; }
    }

    function detachModalDom() {
      cancelSearchRaf(); closeConfirm();
      if (keyHandler && typeof doc.removeEventListener === 'function') doc.removeEventListener('keydown', keyHandler, true);
      keyHandler = null;
      if (backdropEl) safe(() => backdropEl.remove());
    }

    function destroyModalDom() {
      detachModalDom();
      backdropEl = subtitleEl = searchInputEl = projectSelectEl = sortSelectEl = null;
      groupBtnEl = groupBtnLabelEl = subbarEl = selectAllInputEl = selectAllLabelEl = null;
      bulkWrapEl = selectedCountEl = bulkUnarchiveBtn = bulkDeleteBtn = bulkClearBtn = null;
      bodyEl = titleTextEl = closeModalBtn = null;
      lastProjectOptsSig = lastSortOptsLang = '';
    }

    function removeSidebarButton() {
      if (navWrapEl) { safe(() => navWrapEl.remove()); navWrapEl = null; }
      navColEl = navBtnEl = navLabelEl = null;
      lastNavLangSig = '';
    }

    function isBtnMounted() {
      return Boolean(navWrapEl && navBtnEl && navBtnEl.parentElement === navWrapEl && navWrapEl.parentElement && (typeof navWrapEl.isConnected === 'boolean' ? navWrapEl.isConnected : true));
    }

    function readNavLangSig() {
      const prev = navWrapEl?.previousElementSibling;
      const tailChildren = prev?.children;
      const tailEl = tailChildren && tailChildren.length ? tailChildren[tailChildren.length - 1] : null;
      return `${rawLang}|${tailEl?.textContent || ''}`;
    }

    function ensureSidebarButton() {
      if (destroyed || !enabled) { removeSidebarButton(); return false; }
      UI.ensureStyle(doc);
      const nc = qs(doc, '[data-testid="new-conversation-button"]');
      const navCol = nc?.parentElement || null;
      const navWrap = navCol?.parentElement || null;
      if (!navWrap) return false;
      navColEl = navCol;

      const labelText = UI.resolveNavButtonLabel(doc, rawLang, win?.navigator);
      if (isBtnMounted() && navWrapEl.parentElement === navWrap) {
        if (navLabelEl && navLabelEl.textContent !== labelText) navLabelEl.textContent = labelText;
        if (attr(navBtnEl, 'aria-label') !== labelText) attr(navBtnEl, 'aria-label', labelText);
        lastNavLangSig = readNavLangSig();
        return true;
      }

      if (navWrapEl) safe(() => navWrapEl.remove());
      for (const stale of navWrap.querySelectorAll?.('.ag-lite-arch-nav-wrap') || []) safe(() => stale.remove());

      navWrapEl = markOwned(el(doc, 'div', 'ag-lite-arch-nav-wrap', null, { 'data-ag-lite-arch-owned': '1' }));
      const icoSpan = el(doc, 'span', 'shrink-0 flex items-center', null, null);
      add(icoSpan, makeIcon(doc, 'archive', 16));
      navLabelEl = el(doc, 'span', 'truncate', labelText);
      navBtnEl = el(doc, 'button', BTN_CLASS, null, {
        'data-testid': 'ag-lite-archived-conversations-button',
        'aria-label': labelText,
        title: '',
      });
      add(navBtnEl, icoSpan, navLabelEl);
      on(navBtnEl, 'click', (e) => { stop(e); open(); });
      add(navWrapEl, navBtnEl);
      add(navWrap, navWrapEl);
      lastNavLangSig = readNavLangSig();
      return true;
    }

    function isRelevantMutationRecord(m) {
      if (!m || m.type !== 'childList') return false;
      if (!isBtnMounted()) return Boolean(m.addedNodes && m.addedNodes.length);
      if (m.removedNodes && m.removedNodes.length && navWrapEl.isConnected === false) return true;
      const tgt = m.target;
      return Boolean(navColEl && (tgt === navColEl || navColEl.contains?.(tgt)));
    }

    function scheduleEnsureSidebarButton() {
      if (destroyed || obsTimer) return;
      obsTimer = setTimeout(() => {
        obsTimer = 0;
        if (!destroyed && enabled) ensureSidebarButton();
      }, 80);
      if (obsTimer && typeof obsTimer.unref === 'function') obsTimer.unref();
    }

    function startObserver() {
      if (observer || destroyed || !doc.body) return;
      const MO = win?.MutationObserver || G.MutationObserver;
      if (typeof MO !== 'function') return;
      observer = new MO((records) => {
        if (destroyed || obsTimer) return;
        if (Array.isArray(records) && records.length) {
          let hit = false;
          for (let i = 0; i < records.length; i++) {
            if (isRelevantMutationRecord(records[i])) { hit = true; break; }
          }
          if (!hit && isBtnMounted() && readNavLangSig() === lastNavLangSig) return;
        } else if (isBtnMounted() && readNavLangSig() === lastNavLangSig) {
          return;
        }
        scheduleEnsureSidebarButton();
      });
      safe(() => observer.observe(doc.body, { childList: true, subtree: true }));
    }

    function stopObserver() {
      if (obsTimer) { clearTimeout(obsTimer); obsTimer = 0; }
      if (observer) { safe(() => observer.disconnect()); observer = null; }
    }

    function scheduleIdleWarmProbe() {
      if (warmIdleId || typeof win?.requestIdleCallback !== 'function') return;
      warmIdleId = win.requestIdleCallback(() => {
        warmIdleId = 0;
        if (!destroyed && enabled) safe(() => host.probe());
      }, { timeout: 1200 });
    }

    function cancelIdleWarmProbe() {
      if (!warmIdleId) return;
      const id = warmIdleId;
      warmIdleId = 0;
      safe(() => win?.cancelIdleCallback?.(id));
    }

    function syncItemIndex() {
      itemById.clear();
      for (const it of cachedData.items) itemById.set(it.cascadeId, it);
      for (const sid of [...state.selectedIds]) {
        if (!itemById.has(sid)) state.selectedIds.delete(sid);
      }
      if (state.projectFilter !== 'all' && !cachedData.projects.some((p) => p.id === state.projectFilter)) {
        state.projectFilter = 'all';
      }
    }

    function loadData() {
      const t = getT();
      cachedData = host.readArchivedConversations(t.untitled, t.outsideProject);
      syncItemIndex();
    }

    function getFilteredSortedItems() {
      const q = state.query.trim().toLowerCase();
      const pf = state.projectFilter;
      let list = cachedData.items;
      if (pf !== 'all' || q) {
        list = list.filter((it) => {
          if (pf !== 'all' && it.projectId !== pf) return false;
          if (!q) return true;
          const sk = it.searchKey || `${it.title}\n${it.projectName}`.toLowerCase();
          return sk.includes(q);
        });
      } else {
        list = [...list];
      }
      const byNewest = (a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title);
      if (state.sortBy === 'oldest') list.sort((a, b) => a.updatedAt - b.updatedAt || a.title.localeCompare(b.title));
      else if (state.sortBy === 'project') list.sort((a, b) => a.projectName.localeCompare(b.projectName) || byNewest(a, b));
      else if (state.sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title) || byNewest(a, b));
      else list.sort(byNewest);
      return list;
    }

    function renderProjectOptions(t) {
      if (!projectSelectEl) return;
      const sig = `${currentLang}|${cachedData.projects.map((p) => `${p.id}:${p.name}`).join('\u0001')}`;
      const prevVal = state.projectFilter;
      if (sig !== lastProjectOptsSig) {
        lastProjectOptsSig = sig;
        clearEl(projectSelectEl);
        add(projectSelectEl, el(doc, 'option', null, t.allProjects, { value: 'all' }));
        for (const p of cachedData.projects) {
          add(projectSelectEl, el(doc, 'option', null, p.name, { value: p.id }));
        }
      }
      const nextVal = cachedData.projects.some((p) => p.id === prevVal) ? prevVal : 'all';
      projectSelectEl.value = nextVal;
      state.projectFilter = nextVal;
    }

    function renderSortOptions(t) {
      if (!sortSelectEl) return;
      if (lastSortOptsLang !== currentLang) {
        lastSortOptsLang = currentLang;
        clearEl(sortSelectEl);
        for (const [val, lbl] of [['newest', t.sortNewest], ['oldest', t.sortOldest], ['project', t.sortProject], ['title', t.sortTitle]]) {
          add(sortSelectEl, el(doc, 'option', null, lbl, { value: val }));
        }
      }
      sortSelectEl.value = state.sortBy;
    }

    function updateGroupToggleUi(t) {
      if (!groupBtnEl) return;
      groupBtnEl.classList[state.grouped ? 'add' : 'remove']('is-active');
      const lbl = state.grouped ? t.flatList : t.groupByProject;
      if (groupBtnLabelEl && groupBtnLabelEl.textContent !== lbl) groupBtnLabelEl.textContent = lbl;
      attr(groupBtnEl, 'aria-pressed', state.grouped ? 'true' : 'false');
      attr(groupBtnEl, 'title', lbl);
    }

    function renderSubbar(t, visible) {
      if (!subbarEl || !selectAllInputEl || !bulkWrapEl) return;
      subbarEl.style.display = cachedData.items.length > 0 ? 'flex' : 'none';
      const visCount = visible.length;
      let selVisCount = 0;
      for (let i = 0; i < visCount; i++) {
        if (state.selectedIds.has(visible[i].cascadeId)) selVisCount++;
      }
      const allVisSelected = visCount > 0 && selVisCount === visCount;
      const someVisSelected = selVisCount > 0 && !allVisSelected;
      selectAllInputEl.checked = allVisSelected;
      selectAllInputEl.indeterminate = someVisSelected;
      selectAllInputEl.disabled = state.busy || visCount === 0;
      if (selectAllLabelEl && selectAllLabelEl.textContent !== t.selectAll) selectAllLabelEl.textContent = t.selectAll;

      const selSize = state.selectedIds.size;
      bulkWrapEl.style.display = selSize > 0 ? 'inline-flex' : 'none';
      if (selectedCountEl) selectedCountEl.textContent = fmt(t.selectedCount, selSize);
      if (bulkUnarchiveBtn) {
        if (bulkUnarchiveBtn.textContent !== t.bulkUnarchive) bulkUnarchiveBtn.textContent = t.bulkUnarchive;
        bulkUnarchiveBtn.disabled = state.busy || selSize === 0;
      }
      if (bulkDeleteBtn) {
        if (bulkDeleteBtn.textContent !== t.bulkDelete) bulkDeleteBtn.textContent = t.bulkDelete;
        bulkDeleteBtn.disabled = state.busy || selSize === 0;
      }
      if (bulkClearBtn) {
        if (bulkClearBtn.textContent !== t.clearSel) bulkClearBtn.textContent = t.clearSel;
        bulkClearBtn.disabled = state.busy || selSize === 0;
      }
    }

    function syncSelectionDomInPlace() {
      if (!bodyEl) return;
      for (const row of bodyEl.querySelectorAll?.('[data-testid="ag-lite-archived-row"]') || []) {
        const cid = attr(row, 'data-cascade-id') || '';
        const sel = state.selectedIds.has(cid);
        attr(row, 'data-selected', sel ? '1' : '0');
        const cb = qs(row, '[data-testid="ag-lite-archived-row-checkbox"]');
        if (cb) { cb.checked = sel; cb.disabled = state.busy; }
      }
      renderSubbar(getT(), visibleCache);
    }

    function syncBusyDomInPlace() {
      if (!bodyEl) return;
      for (const ctl of bodyEl.querySelectorAll?.('input, button') || []) {
        if (attr(ctl, 'data-arch-group-head') === '1') continue;
        ctl.disabled = state.busy;
      }
      renderSubbar(getT(), visibleCache);
    }

    function pruneOptimisticIds(cids) {
      const drop = new Set(cids);
      cachedData = {
        items: cachedData.items.filter((it) => !drop.has(it.cascadeId)),
        projects: cachedData.projects,
      };
      syncItemIndex();
    }

    async function runUnarchive(cids) {
      if (state.busy || !cids.length) return;
      const t = getT();
      state.busy = true;
      syncBusyDomInPlace();
      const res = await host.unarchiveConversations(cids);
      state.busy = false;
      for (const id of cids) state.selectedIds.delete(id);
      if (res.okCount > 0) {
        if (res.failCount === 0) pruneOptimisticIds(cids);
        showToast(fmt(t.unarchivedToast, res.okCount));
      } else {
        showToast(t.failedToast);
      }
      if (!destroyed && state.open) refreshDataAndView();
    }

    async function runDelete(cids) {
      if (state.busy || !cids.length) return;
      const t = getT();
      state.busy = true;
      closeConfirm();
      syncBusyDomInPlace();
      const res = await host.deleteConversations(cids);
      state.busy = false;
      for (const id of cids) state.selectedIds.delete(id);
      if (res.okCount > 0) {
        if (res.failCount === 0) pruneOptimisticIds(cids);
        showToast(fmt(t.deletedToast, res.okCount));
      } else {
        showToast(t.failedToast);
      }
      if (!destroyed && state.open) refreshDataAndView();
    }

    function openConfirm(cids, singleTitle = '') {
      if (!cids.length || state.busy) return;
      closeConfirm();
      const t = getT();
      state.confirmIds = [...cids];
      state.confirmTitleText = singleTitle;

      confirmBackdropEl = markOwned(el(doc, 'div', 'ag-lite-arch-confirm-backdrop', null, {
        'data-testid': 'ag-lite-archived-confirm-backdrop',
        'data-ag-lite-arch-owned': '1',
      }));
      const dlg = el(doc, 'div', 'ag-lite-arch-confirm', null, { role: 'alertdialog', 'aria-modal': 'true' });
      const msgText = cids.length === 1
        ? fmt(t.confirmSingleMsg, singleTitle || t.untitled)
        : fmt(t.confirmBulkMsg, cids.length);
      const cancelBtn = el(doc, 'button', 'ag-lite-arch-btn', t.cancel, { 'data-testid': 'ag-lite-archived-confirm-cancel' });
      const okBtn = el(doc, 'button', 'ag-lite-arch-btn ag-lite-arch-btn-danger-solid', t.deletePerm, { 'data-testid': 'ag-lite-archived-confirm-delete' });
      on(cancelBtn, 'click', (e) => { stop(e); closeConfirm(); });
      on(okBtn, 'click', (e) => { stop(e); void runDelete(state.confirmIds || []); });
      on(confirmBackdropEl, 'click', (e) => { if (e.target === confirmBackdropEl) closeConfirm(); });
      const actions = add(el(doc, 'div', 'ag-lite-arch-confirm-actions'), cancelBtn, okBtn);
      add(dlg,
        el(doc, 'div', 'ag-lite-arch-confirm-title', t.confirmTitle),
        el(doc, 'div', 'ag-lite-arch-confirm-msg', msgText),
        actions
      );
      add(confirmBackdropEl, dlg);
      add(getPortalParent(), confirmBackdropEl);
    }

    function buildRowEl(it, t, nowMs) {
      const selected = state.selectedIds.has(it.cascadeId);
      const row = el(doc, 'div', 'ag-lite-arch-row', null, {
        'data-testid': 'ag-lite-archived-row',
        'data-cascade-id': it.cascadeId,
        'data-selected': selected ? '1' : '0',
      });
      const cb = el(doc, 'input', 'ag-lite-arch-checkbox', null, {
        type: 'checkbox',
        'aria-label': it.title,
        'data-testid': 'ag-lite-archived-row-checkbox',
        'data-arch-cb': '1',
      });
      cb.checked = selected;
      cb.disabled = state.busy;

      const titleEl = el(doc, 'div', 'ag-lite-arch-row-title', it.title);
      const badge = add(el(doc, 'span', 'ag-lite-arch-proj-badge'), makeIcon(doc, 'folder', 11), el(doc, 'span', null, it.projectName));
      const timeText = formatRelativeTime(it.updatedAt, t, nowMs);
      const meta = add(el(doc, 'div', 'ag-lite-arch-row-meta'), badge, timeText ? el(doc, 'span', 'ag-lite-arch-time', timeText) : null);
      const mainBtn = el(doc, 'button', 'ag-lite-arch-row-main', null, {
        'data-testid': 'ag-lite-archived-row-open',
        'data-arch-act': 'open',
      });
      mainBtn.disabled = state.busy;
      add(mainBtn, titleEl, meta);

      const restoreBtn = el(doc, 'button', 'ag-lite-arch-action-btn', null, {
        'data-testid': 'ag-lite-archived-row-unarchive',
        'data-arch-act': 'unarchive',
        'aria-label': t.unarchive,
        title: t.unarchive,
      });
      restoreBtn.disabled = state.busy;
      add(restoreBtn, makeIcon(doc, 'unarchive', 13), el(doc, 'span', null, t.unarchive));

      const delBtn = el(doc, 'button', 'ag-lite-arch-action-btn is-danger', null, {
        'data-testid': 'ag-lite-archived-row-delete',
        'data-arch-act': 'delete',
        'aria-label': t.deletePerm,
        title: t.deletePerm,
      });
      delBtn.disabled = state.busy;
      add(delBtn, makeIcon(doc, 'trash', 13));

      const actions = add(el(doc, 'div', 'ag-lite-arch-row-actions'), restoreBtn, delBtn);
      return add(row, cb, mainBtn, actions);
    }

    function handleBodyChange(e) {
      const tgt = e?.target;
      if (!tgt || attr(tgt, 'data-arch-cb') !== '1') return;
      const hitRow = findUpByAttr(tgt, bodyEl, 'data-cascade-id');
      if (!hitRow) return;
      const cid = hitRow.val;
      if (tgt.checked) state.selectedIds.add(cid);
      else state.selectedIds.delete(cid);
      attr(hitRow.node, 'data-selected', tgt.checked ? '1' : '0');
      renderSubbar(getT(), visibleCache);
    }

    function handleBodyClick(e) {
      const tgt = e?.target;
      if (!tgt) return;
      if (attr(tgt, 'data-arch-cb') === '1') {
        e.stopPropagation?.();
        return;
      }
      const grpHit = findUpByAttr(tgt, bodyEl, 'data-arch-group-head');
      if (grpHit) {
        stop(e);
        const grpNode = grpHit.node.parentElement;
        const gid = attr(grpNode, 'data-project-id') || '';
        if (!gid) return;
        const nextCollapsed = !state.collapsedGroups.has(gid);
        if (nextCollapsed) state.collapsedGroups.add(gid);
        else state.collapsedGroups.delete(gid);
        attr(grpNode, 'data-collapsed', nextCollapsed ? '1' : '0');
        return;
      }
      const actHit = findUpByAttr(tgt, bodyEl, 'data-arch-act');
      if (!actHit || state.busy) return;
      const rowHit = findUpByAttr(actHit.node, bodyEl, 'data-cascade-id');
      if (!rowHit) return;
      stop(e);
      const cid = rowHit.val;
      const act = actHit.val;
      if (act === 'open') {
        host.openConversation(cid);
        close();
      } else if (act === 'unarchive') {
        void runUnarchive([cid]);
      } else if (act === 'delete') {
        openConfirm([cid], itemById.get(cid)?.title || '');
      }
    }

    function renderListOnly() {
      if (!backdropEl || !bodyEl) return;
      const t = getT();
      const total = cachedData.items.length;
      const visible = getFilteredSortedItems();
      visibleCache = visible;
      if (subtitleEl) {
        subtitleEl.textContent = (total === visible.length)
          ? fmt(t.countSummary, total)
          : fmt(t.filteredSummary, visible.length, total);
      }
      updateGroupToggleUi(t);
      renderSubbar(t, visible);
      clearEl(bodyEl);

      if (total === 0) {
        add(bodyEl, add(el(doc, 'div', 'ag-lite-arch-empty', null, { 'data-testid': 'ag-lite-archived-empty' }),
          makeIcon(doc, 'archive', 28),
          el(doc, 'div', 'ag-lite-arch-empty-title', t.emptyTitle),
          el(doc, 'div', 'ag-lite-arch-empty-hint', t.emptyHint)
        ));
        return;
      }
      if (visible.length === 0) {
        add(bodyEl, add(el(doc, 'div', 'ag-lite-arch-empty', null, { 'data-testid': 'ag-lite-archived-no-match' }),
          makeIcon(doc, 'search', 26),
          el(doc, 'div', 'ag-lite-arch-empty-title', t.noMatchTitle),
          el(doc, 'div', 'ag-lite-arch-empty-hint', t.noMatchHint)
        ));
        return;
      }

      const nowMs = Date.now();
      const sink = typeof doc.createDocumentFragment === 'function' ? doc.createDocumentFragment() : bodyEl;
      if (!state.grouped) {
        for (const it of visible) add(sink, buildRowEl(it, t, nowMs));
        if (sink !== bodyEl) add(bodyEl, sink);
        return;
      }

      const groups = new Map();
      for (const it of visible) {
        if (!groups.has(it.projectId)) groups.set(it.projectId, { id: it.projectId, name: it.projectName, items: [] });
        groups.get(it.projectId).items.push(it);
      }
      const groupList = Array.from(groups.values());
      if (state.sortBy === 'project') groupList.sort((a, b) => a.name.localeCompare(b.name));

      for (const grp of groupList) {
        const collapsed = state.collapsedGroups.has(grp.id);
        const grpEl = el(doc, 'div', 'ag-lite-arch-group', null, {
          'data-project-id': grp.id,
          'data-collapsed': collapsed ? '1' : '0',
        });
        const head = el(doc, 'button', 'ag-lite-arch-group-head', null, {
          'data-testid': 'ag-lite-archived-group-toggle',
          'data-arch-group-head': '1',
        });
        const chev = add(el(doc, 'span', 'ag-lite-arch-group-chev'), makeIcon(doc, 'chevronRight', 13));
        add(head, chev, makeIcon(doc, 'folder', 14), el(doc, 'span', null, grp.name), el(doc, 'span', 'ag-lite-arch-group-count', String(grp.items.length)));
        const listEl = el(doc, 'div', 'ag-lite-arch-group-list');
        for (const it of grp.items) add(listEl, buildRowEl(it, t, nowMs));
        add(grpEl, head, listEl);
        add(sink, grpEl);
      }
      if (sink !== bodyEl) add(bodyEl, sink);
    }

    function refreshDataAndView() {
      if (destroyed || !state.open) return;
      const t = getT();
      loadData();
      if (titleTextEl && titleTextEl.textContent !== t.modalTitle) titleTextEl.textContent = t.modalTitle;
      if (closeModalBtn) {
        attr(closeModalBtn, 'aria-label', t.closeLabel);
        attr(closeModalBtn, 'title', t.closeLabel);
      }
      if (searchInputEl) {
        attr(searchInputEl, 'placeholder', t.searchPlaceholder);
        if (searchInputEl.value !== state.query) searchInputEl.value = state.query;
      }
      renderProjectOptions(t);
      renderSortOptions(t);
      renderListOnly();
    }

    function getPortalParent() {
      return doc.body || doc.documentElement;
    }

    function ensureModalShell() {
      if (backdropEl && bodyEl) return;
      const t = getT();
      backdropEl = markOwned(el(doc, 'div', 'ag-lite-arch-backdrop', null, {
        'data-testid': 'ag-lite-archived-modal-backdrop',
        'data-ag-lite-arch-owned': '1',
      }));
      on(backdropEl, 'click', (e) => { if (e.target === backdropEl && !state.busy) close(); });

      const dialog = el(doc, 'div', 'ag-lite-arch-dialog', null, {
        role: 'dialog',
        'aria-modal': 'true',
        'data-testid': 'ag-lite-archived-modal',
      });

      const headIcon = add(el(doc, 'div', 'ag-lite-arch-head-icon'), makeIcon(doc, 'archive', 17));
      titleTextEl = el(doc, 'h2', 'ag-lite-arch-title', t.modalTitle);
      subtitleEl = el(doc, 'div', 'ag-lite-arch-subtitle', '');
      const headLeft = add(el(doc, 'div', 'ag-lite-arch-head-title-wrap'), headIcon, add(el(doc, 'div', 'ag-lite-arch-head-text'), titleTextEl, subtitleEl));
      closeModalBtn = el(doc, 'button', 'ag-lite-arch-icon-btn', null, {
        'data-testid': 'ag-lite-archived-modal-close',
        'aria-label': t.closeLabel,
        title: t.closeLabel,
      });
      add(closeModalBtn, makeIcon(doc, 'close', 16));
      on(closeModalBtn, 'click', (e) => { stop(e); if (!state.busy) close(); });
      const head = add(el(doc, 'div', 'ag-lite-arch-head'), headLeft, closeModalBtn);

      searchInputEl = el(doc, 'input', 'ag-lite-arch-input', null, {
        type: 'search',
        placeholder: t.searchPlaceholder,
        'data-testid': 'ag-lite-archived-search',
      });
      searchInputEl.value = state.query;
      on(searchInputEl, 'input', () => {
        state.query = String(searchInputEl.value || '');
        if (cachedData.items.length > 40 && typeof win?.requestAnimationFrame === 'function') {
          if (searchRaf) return;
          searchRaf = win.requestAnimationFrame(() => {
            searchRaf = 0;
            if (!destroyed && state.open) renderListOnly();
          });
        } else {
          renderListOnly();
        }
      });
      const searchBox = add(el(doc, 'div', 'ag-lite-arch-search-box'), add(el(doc, 'span', 'ag-lite-arch-search-ico'), makeIcon(doc, 'search', 14)), searchInputEl);

      projectSelectEl = el(doc, 'select', 'ag-lite-arch-select', null, { 'data-testid': 'ag-lite-archived-project-filter', 'aria-label': t.allProjects });
      on(projectSelectEl, 'change', () => { state.projectFilter = String(projectSelectEl.value || 'all'); renderListOnly(); });

      sortSelectEl = el(doc, 'select', 'ag-lite-arch-select', null, { 'data-testid': 'ag-lite-archived-sort' });
      on(sortSelectEl, 'change', () => { state.sortBy = String(sortSelectEl.value || 'newest'); renderListOnly(); });

      groupBtnLabelEl = el(doc, 'span', null, t.groupByProject);
      groupBtnEl = add(el(doc, 'button', 'ag-lite-arch-toggle-btn', null, { 'data-testid': 'ag-lite-archived-group-toggle' }), makeIcon(doc, 'group', 14), groupBtnLabelEl);
      on(groupBtnEl, 'click', (e) => { stop(e); state.grouped = !state.grouped; renderListOnly(); });

      const toolbar = add(el(doc, 'div', 'ag-lite-arch-toolbar'), searchBox, projectSelectEl, sortSelectEl, groupBtnEl);

      selectAllInputEl = el(doc, 'input', 'ag-lite-arch-checkbox', null, { type: 'checkbox', 'data-testid': 'ag-lite-archived-select-all' });
      on(selectAllInputEl, 'change', () => {
        if (selectAllInputEl.checked) for (const it of visibleCache) state.selectedIds.add(it.cascadeId);
        else for (const it of visibleCache) state.selectedIds.delete(it.cascadeId);
        syncSelectionDomInPlace();
      });
      selectAllLabelEl = el(doc, 'span', null, t.selectAll);
      const checkLbl = add(el(doc, 'label', 'ag-lite-arch-check-label'), selectAllInputEl, selectAllLabelEl);

      selectedCountEl = el(doc, 'span', null, '');
      bulkUnarchiveBtn = el(doc, 'button', 'ag-lite-arch-btn ag-lite-arch-btn-primary', t.bulkUnarchive, { 'data-testid': 'ag-lite-archived-bulk-unarchive' });
      on(bulkUnarchiveBtn, 'click', (e) => { stop(e); void runUnarchive([...state.selectedIds]); });
      bulkDeleteBtn = el(doc, 'button', 'ag-lite-arch-btn ag-lite-arch-btn-danger', t.bulkDelete, { 'data-testid': 'ag-lite-archived-bulk-delete' });
      on(bulkDeleteBtn, 'click', (e) => { stop(e); openConfirm([...state.selectedIds]); });
      bulkClearBtn = el(doc, 'button', 'ag-lite-arch-btn', t.clearSel, { 'data-testid': 'ag-lite-archived-bulk-clear' });
      on(bulkClearBtn, 'click', (e) => { stop(e); state.selectedIds.clear(); syncSelectionDomInPlace(); });
      bulkWrapEl = add(el(doc, 'div', 'ag-lite-arch-bulk-actions'), selectedCountEl, bulkUnarchiveBtn, bulkDeleteBtn, bulkClearBtn);

      subbarEl = add(el(doc, 'div', 'ag-lite-arch-subbar'), checkLbl, bulkWrapEl);
      bodyEl = el(doc, 'div', 'ag-lite-arch-body', null, { 'data-testid': 'ag-lite-archived-list' });
      on(bodyEl, 'change', handleBodyChange);
      on(bodyEl, 'click', handleBodyClick);

      add(dialog, head, toolbar, subbarEl, bodyEl);
      add(backdropEl, dialog);
    }

    function open() {
      if (destroyed || !enabled) return false;
      UI.ensureStyle(doc); detachModalDom();
      state.open = true; host.setWatching(true);
      ensureModalShell();
      add(getPortalParent(), backdropEl);
      keyHandler = (e) => { if (e?.key !== 'Escape' || state.busy) return; stop(e); if (confirmBackdropEl) closeConfirm(); else close(); };
      on(doc, 'keydown', keyHandler, true);
      refreshDataAndView();
      return true;
    }

    function close() { state.open = false; host.setWatching(false); detachModalDom(); }

    function sync(nextCfg = null) {
      if (destroyed) return;
      if (nextCfg && typeof nextCfg === 'object') {
        enabled = !(nextCfg.archivedConversations === 'off' || nextCfg.archivedConversations === false);
        rawLang = nextCfg.language || rawLang;
        currentLang = UI.normalizeLang(rawLang, win?.navigator, doc);
      }
      if (!enabled) {
        cancelIdleWarmProbe(); close(); destroyModalDom(); stopObserver(); removeSidebarButton(); UI.removeStyle(doc);
        return;
      }
      if (!stopThemeWatch) {
        const th = win?.__agLiteTheme || G.__agLiteTheme;
        if (th?.watchTheme) stopThemeWatch = th.watchTheme(doc, win, () => {});
      }
      UI.ensureStyle(doc); ensureSidebarButton(); startObserver(); scheduleIdleWarmProbe();
      if (state.open) refreshDataAndView();
    }

    let api = null;

    function destroy() {
      if (destroyed) return;
      destroyed = true; state.open = false;
      cancelIdleWarmProbe(); stopObserver(); close(); destroyModalDom(); clearToast(); removeSidebarButton();
      if (stopThemeWatch) { safe(stopThemeWatch); stopThemeWatch = null; }
      host.dispose(); UI.removeStyle(doc); itemById.clear(); visibleCache = [];
      for (const stale of doc.querySelectorAll?.('[data-ag-lite-arch-owned="1"]') || []) safe(() => stale.remove());
      if (doc.__agLiteArchivedActive === api) safe(() => { delete doc.__agLiteArchivedActive; });
      if (win && win.__agLiteArchivedActive === api) safe(() => { delete win.__agLiteArchivedActive; });
      if (win && win.__agLiteArchived === api) safe(() => { delete win.__agLiteArchived; });
      if (G.__agLiteArchivedActive === api) safe(() => { delete G.__agLiteArchivedActive; });
      if (G.__agLiteArchived === api) safe(() => { delete G.__agLiteArchived; });
    }

    function getStatus() {
      return {
        status: destroyed ? 'destroyed' : enabled ? 'mounted' : 'off',
        open: state.open, count: cachedData.items.length, watching: host.isWatching(),
        hasButton: Boolean(qs(doc, '[data-testid="ag-lite-archived-conversations-button"]')),
      };
    }

    api = { sync, open, close, destroy, getStatus };
    sync(config);
    return api;
  }

  function mountArchivedConversations(opts = {}) {
    const win = opts.win || opts.root || G.window || G, doc = opts.doc || win?.document || G.document;
    for (const prev of [doc?.__agLiteArchivedActive, win?.__agLiteArchivedActive, win?.__agLiteArchived, G.__agLiteArchivedActive, G.__agLiteArchived]) {
      if (prev && typeof prev.destroy === 'function') { try { prev.destroy(); } catch {} }
    }
    const inst = createArchivedConversationsController({ ...opts, win, doc });
    if (inst) {
      if (doc) { try { doc.__agLiteArchivedActive = inst; } catch {} }
      if (win) { try { win.__agLiteArchivedActive = inst; win.__agLiteArchived = inst; } catch {} }
      try { G.__agLiteArchivedActive = inst; G.__agLiteArchived = inst; } catch {}
    }
    return inst;
  }

  const factoryApi = { createArchivedConversationsController, mountArchivedConversations };
  G.__agLiteArchivedFactory = factoryApi;
  if (typeof window !== 'undefined') window.__agLiteArchivedFactory = factoryApi;
  if (typeof module === 'object' && module.exports) module.exports = factoryApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
