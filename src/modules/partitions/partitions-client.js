// AGY Lite - Project Partitions Controller (3-level sidebar partitioning with atomic persistence)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const UI =
    G.__agLitePartitionsUi ||
    (typeof window !== 'undefined' && window.__agLitePartitionsUi) ||
    (typeof require === 'function' ? require('./partitions-ui.js') : null);
  const HOST =
    G.__agLitePartitionsHost ||
    (typeof window !== 'undefined' && window.__agLitePartitionsHost) ||
    (typeof require === 'function' ? require('./partitions-host.js') : null);
  if (!UI || !HOST) return;

  const {
    STORAGE_KEY, STYLE_ID, HIDE_STYLE_ID, ROOT_ATTR, MAX_VISIBLE_CONVS,
    PARTITIONS_CSS, I18N, safe, fmt, cssEsc, isFn, qs, ga, sa, rectOf, resolveAnchorRect, on, stopEv, onClk, ap,
    resolveLang, markOwned, el, makeIcon, makeIconBtn, formatRelativeTime, positionPopup, buildPopupMenu, openNameDialog, openConfirmDialog, buildProjectBranch,
  } = UI;
  const { normalizeUriKey, parseTsMs, normalizePartitionsState, pruneProjectOrder, reorderProjectInState, bindProjectDragDrop, buildPartitionsRenderSig, createHostBridge } = HOST;
  const makeId = () => 'part-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  const hasOwn = Object.prototype.hasOwnProperty;
  const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const isArr = Array.isArray, isStr = (v) => typeof v === 'string', isObj = (v) => Boolean(v && typeof v === 'object');
  const normKey = (k) => {
    const s = isStr(k) ? k.trim().slice(0, 128) : '';
    return s && !FORBIDDEN_MAP_KEYS.has(s) ? s : '';
  };
  const clrTm = (id) => { if (id) clearTimeout(id); return 0; };

  function createProjectPartitionsController(opts = {}) {
    const win = opts.root || opts.win || G.window || G, doc = opts.doc || win?.document || G.document || null;
    const ls = opts.storage || safe(() => win?.localStorage || G.localStorage) || null;
    let cfgLang = opts.config?.language && opts.config.language !== 'auto' ? opts.config.language : '';
    const docEl = () => doc?.documentElement, byId = (id) => doc?.getElementById?.(id), getListEl = () => qs(doc, '[data-testid="conversation-list-sidebar"]');
    const getLangFn = isFn(opts.getLang)
      ? opts.getLang
      : () => cfgLang || safe(() => win?.__agLiteConfig?.language) || docEl()?.lang || '';

    let enabled = opts.enabled !== false && opts.mode !== 'off' && opts.config?.projectPartitions !== false && opts.config?.projectPartitions !== 'off';
    let destroyed = false;
    let state = { version: 1, partitions: [], projectToPartition: Object.create(null), expandedProjects: Object.create(null) };
    const partsArr = () => state.partitions, p2pObj = () => state.projectToPartition, expObj = () => state.expandedProjects;
    const findPart = (id) => partsArr().find((p) => p.id === id), findPartIdx = (id) => partsArr().findIndex((p) => p.id === id);
    const getPartId = (pid) => { const k = normKey(pid), m = p2pObj(); return k && hasOwn.call(m, k) ? m[k] : ''; };
    const isProjExpanded = (pid) => { const k = normKey(pid), m = expObj(); return Boolean(k && hasOwn.call(m, k) && m[k]); };
    const showAllConvsFor = new Set(), knownProjectIds = new Set();
    const host = createHostBridge({ win, doc, hostStore: opts.hostStore || null, hostServices: opts.hostServices || null, hostRouter: opts.hostRouter || null, hostClient: opts.hostClient || null, onHostChange: () => scheduleRender() });
    const syncSM = (l, r) => host.syncScrollMargin(l, r);

    let bodyMo = null, obsList = null, renderRaf = 0, pollTm = 0, toastEl = null, toastTm = 0, toastOutTm = 0;
    let trig = null, natEl = null, subEl = null, menuEl = null, wrapEl = null, dlgEl = null, subTm = 0, editingCid = '', draggingProj = false;
    let diskTm = 0, diskTries = 0, diskDone = false, lastSig = '', lastHideSig = '', stopThemeWatch = null;
    const cleanups = [], PB = opts.persistBinding || '__agLitePartitionsCall';
    const curLang = () => resolveLang(getLangFn(), doc, win), L = () => I18N[curLang()] || I18N.en;
    const rmNode = (n) => safe(() => n?.remove?.());
    const saveLs = () => ls && safe(() => ls.setItem(STORAGE_KEY, JSON.stringify(state)));

    function ensureStyleSheet() {
      const de = docEl(), head = !destroyed && enabled && doc && (doc.head || de);
      if (!head) return;
      (win?.__agLiteTheme || G.__agLiteTheme)?.syncThemeAttr?.(doc, win);
      if (!byId(STYLE_ID)) { const s = markOwned(el(doc, 'style', null, PARTITIONS_CSS)); s.id = STYLE_ID; ap(head, s); }
      if (ga(de, ROOT_ATTR) !== '1') sa(de, { [ROOT_ATTR]: '1' });
    }

    function syncHideStyleSheet() {
      const head = doc && (doc.head || docEl());
      if (!head) return;
      const p2p = p2pObj(), ids = enabled ? Object.keys(p2p).filter((k) => Boolean(normKey(k) && hasOwn.call(p2p, k) && p2p[k])).sort() : [];
      const sig = ids.join('\x1f');
      let st = byId(HIDE_STYLE_ID);
      if (sig === lastHideSig && ((ids.length === 0 && !st) || (ids.length > 0 && st?.isConnected))) return;
      lastHideSig = sig;
      if (ids.length === 0) { rmNode(st); return; }
      const sels = [];
      for (const id of ids) { const esc = cssEsc(id); sels.push(`[data-testid="conversation-list-sidebar"] [data-sidebar-section-drop-id="${esc}"]`, `[data-testid="conversation-list-sidebar"] [data-sidebar-section-id="${esc}"]`); }
      const cssText = sels.join(',') + '{height:0!important;min-height:0!important;max-height:0!important;padding:0!important;margin:0!important;border:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;visibility:hidden!important;}';
      if (!st) { st = markOwned(el(doc, 'style')); st.id = HIDE_STYLE_ID; ap(head, st); }
      if (st.textContent !== cssText) st.textContent = cssText;
    }

    const loadState = () => normalizePartitionsState(ls ? safe(() => JSON.parse(ls.getItem(STORAGE_KEY) || '')) : null);
    function callPersist(obj) {
      const fn = win?.[PB] || G?.[PB];
      if (!isFn(fn)) return false;
      safe(() => fn(JSON.stringify(obj)));
      return true;
    }
    const persistDisk = () => callPersist({ action: 'save', data: state });

    function requestDiskLoad() {
      if (destroyed) return;
      if (callPersist({ action: 'load' })) { diskTm = clrTm(diskTm); return; }
      if (!diskDone && diskTries < 8) {
        diskTries += 1;
        clrTm(diskTm);
        diskTm = setTimeout(() => { diskTm = 0; if (!destroyed && !diskDone) requestDiskLoad(); }, 450);
        diskTm?.unref?.();
      }
    }

    function applyPersistedState(rawData, exists = true) {
      if (destroyed) return;
      diskDone = true;
      diskTm = clrTm(diskTm);
      if (exists) {
        const next = normalizePartitionsState(rawData), same = JSON.stringify(next) === JSON.stringify(state);
        state = next;
        saveLs();
        if (!same || !qs(doc, '.ag-lite-partitions-root')) scheduleRender(true);
      } else if (partsArr().length > 0) { persistDisk(); }
    }

    const saveState = () => { saveLs(); persistDisk(); };
    const clrToastTms = () => { toastTm = clrTm(toastTm); toastOutTm = clrTm(toastOutTm); };

    function showToast(msg, o = null) {
      if (destroyed || !doc?.body || !msg) return;
      clrToastTms(); rmNode(toastEl);
      const node = markOwned(el(doc, 'div', 'ag-lite-part-toast', null, { role: 'status', 'aria-live': 'polite' }, [
        el(doc, 'span', 'ag-lite-part-toast-msg', msg),
      ]));
      const dismiss = (imm = false) => {
        clrToastTms();
        if (toastEl !== node) { rmNode(node); return; }
        if (imm) { rmNode(node); toastEl = null; return; }
        node.classList?.add('is-leaving');
        toastOutTm = setTimeout(() => { toastOutTm = 0; if (toastEl === node) { rmNode(node); toastEl = null; } }, 220);
        toastOutTm?.unref?.();
      };
      if (o?.actionLabel && isFn(o.onAction)) {
        const b = el(doc, 'button', 'ag-lite-part-toast-act', o.actionLabel);
        onClk(b, () => { b.disabled = true; dismiss(true); o.onAction(); });
        ap(node, b);
      }
      ap(doc.body, node); toastEl = node;
      toastTm = setTimeout(() => { toastTm = 0; dismiss(false); }, o?.durationMs || (o?.actionLabel ? 4800 : 2200));
      toastTm?.unref?.();
    }

    function copyProjectName(project) {
      const name = String(project?.name || '').trim();
      if (!name) return;
      const cbs = host.getNativeProjectCallbacks(project.id);
      if (cbs?.onCopyClick) { safe(() => cbs.onCopyClick()); return; }
      win?.navigator?.clipboard?.writeText?.(name).catch?.(() => {});
      showToast(L().copied);
    }

    const commitState = (imm = true, toast = '') => { saveState(); scheduleRender(imm); if (toast) showToast(toast); };
    function validPartName(raw, skipId) {
      const name = String(raw || '').trim().slice(0, 60);
      if (!name) return { err: L().emptyName };
      if (partsArr().some((p) => p.id !== skipId && p.name.toLowerCase() === name.toLowerCase())) return { err: L().duplicateName };
      return { name };
    }

    function createPartition(rawName, assignPid = null) {
      const v = validPartName(rawName, '');
      if (v.err) return { ok: false, error: v.err };
      const part = { id: makeId(), name: v.name, collapsed: false };
      partsArr().push(part);
      const ak = normKey(assignPid);
      if (ak) p2pObj()[ak] = part.id;
      commitState(true, ak ? fmt(L().movedTo, v.name) : fmt(L().createdToast, v.name));
      return { ok: true, partition: part };
    }

    function renamePartition(partId, rawName) {
      const v = validPartName(rawName, partId);
      if (v.err) return { ok: false, error: v.err };
      const part = findPart(partId);
      if (!part) return { ok: false, error: 'not-found' };
      part.name = v.name;
      commitState(true, fmt(L().renamedToast, v.name));
      return { ok: true };
    }

    function deletePartition(partId) {
      const ps = partsArr(), idx = findPartIdx(partId);
      if (idx < 0) return;
      ps.splice(idx, 1);
      const p2p = p2pObj();
      for (const pid of Object.keys(p2p)) { if (hasOwn.call(p2p, pid) && p2p[pid] === partId) delete p2p[pid]; }
      commitState(true, L().deletedToast);
    }

    function movePartition(partId, delta) {
      const ps = partsArr(), idx = findPartIdx(partId), next = idx + delta;
      if (idx < 0 || next < 0 || next >= ps.length) return;
      const [item] = ps.splice(idx, 1);
      ps.splice(next, 0, item);
      commitState(true);
    }

    function assignProjectToPartition(projectId, partId) {
      const pid = normKey(projectId), p2p = p2pObj();
      if (!pid) return;
      if (!partId) {
        if (hasOwn.call(p2p, pid) && p2p[pid]) { delete p2p[pid]; pruneProjectOrder(state, pid); commitState(true, L().removedToast); }
        return;
      }
      const part = findPart(partId);
      if (!part) return;
      if (getPartId(pid) !== partId) pruneProjectOrder(state, pid);
      if (isArr(part.projectOrder) && !part.projectOrder.includes(pid)) part.projectOrder.push(pid);
      const nh = qs(doc, `[data-sidebar-section-drop-id="${cssEsc(pid)}"] [data-testid="project-header"]`);
      if (ga(nh, 'aria-expanded') === 'true') expObj()[pid] = true;
      p2p[pid] = partId; part.collapsed = false;
      commitState(true, fmt(L().movedTo, part.name));
    }

    function reorderProjectInPartition(projectId, targetPartId, targetProjectId = '', place = 'before') {
      const res = reorderProjectInState(state, { projectId, targetPartId, targetProjectId, place, readProjects: host.readProjects, getPartId, normKey, doc });
      if (!res?.ok) return false;
      commitState(true, res.moved ? fmt(L().movedTo, res.partName) : '');
      return true;
    }

    function togglePartitionCollapsed(partId) {
      const part = findPart(partId);
      if (part) { part.collapsed = !part.collapsed; commitState(false); }
    }

    function toggleProjectExpanded(projectId, force) {
      const pid = normKey(projectId);
      if (!pid) return;
      const next = typeof force === 'boolean' ? force : !isProjExpanded(pid), exp = expObj();
      if (next) exp[pid] = true; else delete exp[pid];
      commitState(false);
    }

    const cancelCloseSub = () => { subTm = clrTm(subTm); };
    function closeSubmenu() {
      cancelCloseSub();
      if (subEl) { rmNode(subEl); subEl = null; }
      qs(natEl, '.ag-lite-part-menu-item[data-highlighted="1"]')?.removeAttribute?.('data-highlighted');
    }
    const schedCloseSub = () => { cancelCloseSub(); subTm = setTimeout(() => { subTm = 0; closeSubmenu(); }, 170); };
    const closeFloatingMenu = () => {
      closeSubmenu();
      if (wrapEl) { wrapEl.removeAttribute?.('data-menu-open'); wrapEl = null; }
      if (menuEl) { rmNode(menuEl); menuEl = null; }
    };
    const closeDialog = () => { if (dlgEl) { rmNode(dlgEl); dlgEl = null; } };
    function dismissNativeMenu() {
      closeSubmenu();
      if (!natEl) return;
      const ref = natEl; natEl = null;
      safe(() => {
        const Ev = win?.KeyboardEvent || G.KeyboardEvent;
        if (!Ev) return;
        const ev = new Ev('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true });
        ref.dispatchEvent?.(ev); doc.dispatchEvent?.(ev);
      });
    }
    const closeAllPopups = () => { closeFloatingMenu(); dismissNativeMenu(); };
    const mi = (icon, label, fn, extra) => Object.assign({ icon, label, stopPointerDown: true, onClick: () => { closeAllPopups(); fn(); } }, extra);

    function openPartNameDlg({ title, initialValue = '', onSubmit }) {
      closeDialog(); closeAllPopups();
      if (doc?.body) dlgEl = openNameDialog(doc, { title, initialValue, labels: L(), onSubmit, onClose: closeDialog });
    }

    function openPartitionSubmenu(projectId, anchorEl) {
      if (!doc?.body || !anchorEl || !projectId) return;
      cancelCloseSub(); closeSubmenu();
      const ar = rectOf(anchorEl, { left: 100, right: 260, top: 100, bottom: 130 });
      const cur = getPartId(projectId), ps = partsArr(), l = L();
      const items = ps.length === 0
        ? [{ empty: l.noPartitions }]
        : ps.map((p) => mi('partition', p.name, () => assignProjectToPartition(projectId, p.id === cur ? null : p.id), { checked: p.id === cur }));
      if (cur) items.push({ sep: true }, mi('undo', l.removeFromPartition, () => assignProjectToPartition(projectId, null)));
      items.push({ sep: true }, mi('plus', l.newPartition, () => openPartNameDlg({ title: l.newPartition, onSubmit: (val) => createPartition(val, projectId) })));
      const sub = buildPopupMenu(doc, { className: 'ag-lite-part-submenu ag-lite-part-popup', attrs: { 'data-ag-lite-part-submenu': '1' }, items, onPointerEnter: cancelCloseSub, onPointerLeave: schedCloseSub });
      ap(doc.body, sub); subEl = sub;
      sa(anchorEl, { 'data-highlighted': '1' });
      positionPopup(win, sub, ar, 'beside');
    }

    function createPartitionMenuTriggerRow(projectId, nativeStyle) {
      const cur = getPartId(projectId), cp = cur ? findPart(cur) : null;
      const item = markOwned(el(doc, 'button', nativeStyle ? 'ag-lite-part-menu-item agy-overlay-item' : 'ag-lite-part-popup-item ag-lite-part-menu-item', null, { role: 'menuitem', 'aria-haspopup': 'menu' }, [
        el(doc, 'span', 'ag-lite-part-popup-icon', null, null, [makeIcon(doc, 'partition', 15)]),
        el(doc, 'span', 'ag-lite-part-popup-label', L().partition),
        cp ? el(doc, 'span', 'ag-lite-part-menu-badge', cp.name) : null,
        el(doc, 'span', 'ag-lite-part-menu-chev', null, null, [makeIcon(doc, 'chevronRight', 13)]),
      ]));
      const openSub = () => openPartitionSubmenu(projectId, item);
      on(item, 'pointerenter', openSub);
      on(item, 'pointerleave', schedCloseSub);
      on(item, 'pointerdown', stopEv);
      onClk(item, openSub);
      return item;
    }

    function isProjMenuEl(m) {
      if (!m || ga(m, 'data-ag-lite-part-submenu') === '1' || ga(m, 'data-ag-lite-owned') === '1') return false;
      if (trig && Date.now() - trig.ts < 1200 && trig.triggerId) {
        const lid = ga(m, 'aria-labelledby') || ga(qs(m, '[role="menu"]'), 'aria-labelledby') || '';
        if (lid && lid === trig.triggerId) return true;
      }
      return /(?:Copy Project Name|Project Settings|Delete Project|Show in File Explorer|Reveal in Finder|复制项目名称|项目配置|删除项目|在文件资源管理器中显示)/i.test(String(m.textContent || '')) && Boolean(trig && Date.now() - trig.ts < 2000);
    }

    function tryInjectIntoNativeMenu(rootNode) {
      if (!enabled || destroyed || !trig) return false;
      const cands = [];
      if (rootNode?.matches?.('[role="menu"], .agy-overlay')) cands.push(rootNode);
      if (rootNode?.querySelectorAll) cands.push(...rootNode.querySelectorAll('[role="menu"], .agy-overlay'));
      for (const cand of cands) {
        if (!isProjMenuEl(cand)) continue;
        const box = cand.matches?.('[role="menu"]') ? cand : qs(cand, '[role="menu"]') || cand;
        const pid = trig.projectId;
        if (!box || !pid || qs(box, '.ag-lite-part-menu-item')) continue;
        const sep = markOwned(el(doc, 'div', 'ag-lite-part-menu-sep', null, { role: 'separator' }));
        const row = createPartitionMenuTriggerRow(pid, true);
        const items = Array.from(box.children || []).filter((ch) => ga(ch, 'role') === 'menuitem' || ch.matches?.('.agy-overlay-item, button'));
        const del = items.find((n) => /(?:Delete Project|Remove Project|删除项目)/i.test(n.textContent || ''));
        if (del && del.parentElement === box) { box.insertBefore(row, del); box.insertBefore(sep, del); }
        else ap(box, sep, row);
        for (const sib of items) { if (!sib._agLiteHoverBound) { sib._agLiteHoverBound = true; on(sib, 'pointerenter', closeSubmenu); } }
        natEl = cand;
        return true;
      }
      return false;
    }

    function openFloatingPopup(anchor, className, items, hostEl = null) {
      if (!doc?.body || (!anchor && !hostEl)) return;
      closeAllPopups();
      const anchorRect = resolveAnchorRect(anchor, hostEl);
      const menu = buildPopupMenu(doc, { className, items });
      ap(doc.body, menu); menuEl = menu;
      if (hostEl) { wrapEl = hostEl; hostEl.setAttribute?.('data-menu-open', '1'); }
      positionPopup(win, menu, anchorRect, 'below');
    }

    function openProjectOptionsMenu(project, anchor) {
      if (!project) return;
      const cbs = host.getNativeProjectCallbacks(project.id), po = { iconSize: 15, onPointerEnter: closeSubmenu };
      const items = [mi('copy', L().copyProjectName, () => copyProjectName(project), po)];
      if (cbs?.onSettingsClick) items.push(mi('settings', L().projectSettings, () => safe(() => cbs.onSettingsClick()), po));
      if (cbs?.onRevealClick) items.push(mi('external', L().revealInExplorer, () => safe(() => cbs.onRevealClick()), po));
      items.push({ sep: true }, { node: createPartitionMenuTriggerRow(project.id, false) });
      if (cbs?.onDeleteClick) items.push({ sep: true }, mi('trash', L().deleteProject, () => safe(() => cbs.onDeleteClick()), Object.assign({ danger: true }, po)));
      openFloatingPopup(anchor, 'ag-lite-part-popup ag-lite-part-project-menu', items);
    }

    function openPartitionOptionsMenu(partition, partIndex, anchorBtn) {
      if (!partition) return;
      const ps = partsArr(), l = L();
      openFloatingPopup(anchorBtn, 'ag-lite-part-popup', [
        mi('edit', l.renamePartition, () => openPartNameDlg({ title: l.renamePartition, initialValue: partition.name, onSubmit: (val) => renamePartition(partition.id, val) })),
        mi('arrowUp', l.moveUp, () => movePartition(partition.id, -1), { disabled: partIndex <= 0 }),
        mi('arrowDown', l.moveDown, () => movePartition(partition.id, 1), { disabled: partIndex >= ps.length - 1 }),
        { sep: true },
        mi('plus', l.newPartition, () => openPartNameDlg({ title: l.newPartition, onSubmit: (val) => createPartition(val) })),
        { sep: true },
        mi('trash', l.deletePartition, () => deletePartition(partition.id), { danger: true }),
      ]);
    }

    function ensureProjectsHeaderAddBtn(listEl) {
      const sh = qs(listEl, '[data-testid="section-header"][data-title="Projects"]');
      const addBtn = qs(sh, '[data-testid="sidebar-add-project-button"]'), bar = addBtn?.parentElement;
      if (!bar) return;
      let btn = qs(bar, '.ag-lite-part-add-btn');
      if (!enabled) { rmNode(btn); return; }
      const lbl = L().newPartition;
      if (!btn) {
        btn = markOwned(makeIconBtn(doc, 'partitionAdd', 15, lbl, () => openPartNameDlg({ title: lbl, onSubmit: (val) => createPartition(val) }), 'ag-lite-part-add-btn agy-button agy-button-icon-sm'));
        bar.insertBefore(btn, addBtn);
      } else if (btn.title !== lbl) { sa(btn, { 'aria-label': lbl, title: lbl }); }
    }

    const runConvAction = (promise, onOk) => Promise.resolve(promise).then((r) => {
      if (destroyed) return;
      if (r?.ok) { onOk?.(r); scheduleRender(false); }
      else showToast(L().actionFailed);
    });

    function startInlineRename(conv, wrap) {
      if (!doc || !wrap || ga(wrap, 'data-editing') === '1') return;
      const titleEl = qs(wrap, '.ag-lite-part-conv-title');
      if (!titleEl) return;
      wrap.setAttribute('data-editing', '1'); editingCid = conv.cascadeId;
      const inp = el(doc, 'input', 'ag-lp-ci');
      inp.type = 'text'; inp.maxLength = 200; inp.value = conv.title || '';
      const box = el(doc, 'div', 'ag-lp-ce', null, null, [inp]);
      ap(wrap, box);
      let done = false;
      const onBlur = () => finish(true);
      const finish = (commit) => {
        if (done) return;
        done = true; inp.removeEventListener('blur', onBlur);
        const next = String(inp.value || '').trim().slice(0, 200);
        rmNode(box); wrap.removeAttribute('data-editing'); editingCid = '';
        if (commit && next && next !== conv.title) {
          titleEl.textContent = next; titleEl.setAttribute('title', next);
          runConvAction(host.renameConversation(conv.cascadeId, next));
        } else scheduleRender(false);
      };
      const stop = (e) => e.stopPropagation();
      for (const ev of ['click', 'dblclick', 'pointerdown']) on(inp, ev, stop);
      on(inp, 'keydown', (e) => {
        stop(e);
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      on(inp, 'blur', onBlur);
      setTimeout(() => { if (!done) safe(() => { inp.focus?.(); inp.select?.(); }); }, 0);
    }

    function handleConvArchive(conv) {
      const l = L(), title = conv.title || l.untitled;
      return runConvAction(host.archiveConversation(conv.cascadeId), (r) => {
        if (!r.silent) showToast(fmt(l.archivedToast, title), { actionLabel: l.undo, onAction: () => runConvAction(host.unarchiveConversation(conv.cascadeId)) });
      });
    }

    function openConvDeleteConfirm(conv) {
      closeDialog(); closeAllPopups();
      if (!doc?.body) return;
      const l = L();
      dlgEl = openConfirmDialog(doc, {
        title: l.delConvTitle, message: fmt(l.delConvMsg, conv.title || l.untitled),
        confirmLabel: l.deleteConv, cancelLabel: l.cancel, danger: true,
        onConfirm: () => runConvAction(host.deleteConversation(conv.cascadeId)), onClose: closeDialog,
      });
    }

    function openConvContextMenu(conv, proj, wrap, anchor) {
      if (!doc?.body || !conv) return;
      const l = L(), cid = conv.cascadeId, run = (fn) => () => runConvAction(fn());
      const cp = (t, msg) => () => { if (host.copyText(t)) showToast(msg); };
      const sp = (m) => () => { const r = host.splitConversation(cid, m, proj?.id); if (!r?.ok && r?.unsupported) showToast(l.splitErr); };
      const items = [
        mi(conv.pinned ? 'unpin' : 'pin', conv.pinned ? l.unpinConv : l.pinConv, run(() => host.togglePinConversation(cid, !conv.pinned, conv.conversationGroupId))),
        mi('unread', conv.unread ? l.markRead : l.markUnread, run(() => host.setConversationUnread(cid, !conv.unread))),
        mi('edit', l.renameConv, () => startInlineRename(conv, wrap)),
        mi('archive', l.archiveConv, () => handleConvArchive(conv)),
        { sep: true },
        mi('copy', l.copyTitle, cp(conv.title || '', l.copiedTitle)),
        mi('copy', l.copyId, cp(cid, l.copiedId)),
        mi('split', l.splitRight, sp('right')),
        mi('splitDown', l.splitDown, sp('down')),
      ];
      if (conv.running) items.push(mi('stop', l.stopConv, run(() => host.stopConversation(cid))));
      items.push({ sep: true }, mi('trash', l.deleteConv, () => openConvDeleteConfirm(conv), { danger: true }));
      openFloatingPopup(anchor, 'ag-lite-part-popup ag-lp-cm', items, wrap);
    }

    function renderPartitions() {
      if (destroyed || !doc || editingCid || draggingProj) return;
      ensureStyleSheet();
      const listEl = getListEl();
      if (!listEl) { lastSig = ''; host.syncScrollMargin(null, null); syncHideStyleSheet(); return; }
      const listChanged = obsList !== listEl; obsList = listEl;
      ensureProjectsHeaderAddBtn(listEl);

      const existingRoot = qs(listEl, '.ag-lite-partitions-root'), ps = partsArr();
      if (!enabled || ps.length === 0) {
        lastSig = ''; rmNode(existingRoot); syncSM(null, null); syncHideStyleSheet(); return;
      }

      const { projects, seenIds } = host.readProjects();
      let hasNewProj = false;
      for (const p of projects) { if (!knownProjectIds.has(p.id)) { knownProjectIds.add(p.id); hasNewProj = true; } }
      if (listChanged || hasNewProj) host.captureAllNativeProjectCallbacks();

      const lang = curLang(), labels = L(), convsByProject = host.readConversationsByProject(projects, labels.untitled), activeCid = host.getActiveCascadeId();
      const projectsByPart = new Map(ps.map((p) => [p.id, []])), p2p = p2pObj();
      for (const p of projects) { const partId = getPartId(p.id); if (partId && projectsByPart.has(partId)) projectsByPart.get(partId).push(p); }
      for (const k of Object.keys(p2p)) { if (hasOwn.call(p2p, k) && p2p[k] && !seenIds.has(k)) { host.noteMissingProject?.(k); break; } }
      for (const part of ps) {
        if (!isArr(part.projectOrder) || !part.projectOrder.length) continue;
        const arr = projectsByPart.get(part.id), idx = new Map(part.projectOrder.map((id, i) => [id, i]));
        if (arr && arr.length > 1) arr.sort((a, b) => (idx.get(a.id) ?? 1e9) - (idx.get(b.id) ?? 1e9));
      }

      const renderSig = buildPartitionsRenderSig({ enabled, lang, nowLabel: labels.now, state, activeCid, projects, projectsByPart, convsByProject, showAllConvsFor, maxVisibleConvs: MAX_VISIBLE_CONVS, formatRelativeTime });
      if (existingRoot && existingRoot.isConnected && renderSig === lastSig) { syncSM(listEl, existingRoot); syncHideStyleSheet(); return; }

      const openConv = (cid) => { host.navigateToConversation(cid); setTimeout(() => scheduleRender(false), 60); };
      const toggleAll = (pid, cur) => { if (cur) showAllConvsFor.delete(pid); else showAllConvsFor.add(pid); scheduleRender(false); };
      const rootEl = existingRoot || markOwned(el(doc, 'div', 'ag-lite-partitions-root', null, { 'data-ag-lite-partitions': '1' }));
      bindProjectDragDrop(rootEl, { onReorder: reorderProjectInPartition, onDragChange: (v) => { draggingProj = v; }, closeAll: closeAllPopups });
      const items = ps.map((part, pi) => {
        const partProjects = projectsByPart.get(part.id) || [], collapsed = Boolean(part.collapsed);
        const toggleBtn = el(doc, 'button', 'ag-lite-part-sec-toggle', null, { 'aria-expanded': collapsed ? 'false' : 'true' }, [
          el(doc, 'span', 'ag-lite-part-sec-title', part.name),
          el(doc, 'span', 'ag-lite-part-sec-chev', null, null, [makeIcon(doc, 'chevronRight', 13)]),
        ]);
        onClk(toggleBtn, () => togglePartitionCollapsed(part.id));
        const headRow = el(doc, 'div', 'ag-lite-part-sec-head bg-sidebar', null, { 'data-ag-lite-part-header': '1' }, [
          toggleBtn,
          el(doc, 'div', 'ag-lite-part-sec-actions', null, null, [makeIconBtn(doc, 'moreVert', 14, labels.partitionOptions, (b) => openPartitionOptionsMenu(part, pi, b))]),
        ]);
        const bodyInner = el(doc, 'div', 'ag-lite-part-grid-inner');
        if (partProjects.length === 0) ap(bodyInner, el(doc, 'div', 'ag-lite-part-empty', labels.emptyProjects));
        else {
          for (const proj of partProjects) {
            ap(bodyInner, buildProjectBranch(doc, {
              proj, convs: convsByProject.get(proj.id) || [], expanded: isProjExpanded(proj.id), activeCid,
              showAll: showAllConvsFor.has(proj.id), labels, onToggleExpand: toggleProjectExpanded,
              onProjectOptions: openProjectOptionsMenu, onNewConv: host.navigateToNewConversation,
              onOpenConv: openConv, onToggleShowAll: toggleAll,
              onConvArchive: handleConvArchive, onConvContextMenu: openConvContextMenu, onConvDblClick: startInlineRename,
            }));
          }
        }
        return el(doc, 'div', 'ag-lite-part-section', null, { 'data-part-id': part.id, 'data-collapsed': collapsed ? 'true' : 'false' }, [
          headRow,
          el(doc, 'div', 'ag-lite-part-grid', null, { 'data-collapsed': collapsed ? '1' : '0' }, [bodyInner]),
        ]);
      });

      if (isFn(rootEl.replaceChildren)) rootEl.replaceChildren(...items);
      else { while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild); ap(rootEl, ...items); }
      if (!existingRoot) {
        if (listEl.firstChild && isFn(listEl.insertBefore)) listEl.insertBefore(rootEl, listEl.firstChild);
        else ap(listEl, rootEl);
      }
      lastSig = renderSig; syncSM(listEl, rootEl); syncHideStyleSheet();
    }

    function cancelPendingRaf() {
      if (!renderRaf) return;
      const id = renderRaf; renderRaf = 0;
      safe(() => (isFn(win?.cancelAnimationFrame) ? win.cancelAnimationFrame(id) : cancelAnimationFrame(id)));
    }

    function scheduleRender(immediate = false) {
      if (destroyed) return;
      if (immediate) { cancelPendingRaf(); safe(renderPartitions); return; }
      if (renderRaf) return;
      let ran = 0;
      const raf = win?.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      renderRaf = raf(() => { ran = 1; renderRaf = 0; if (!destroyed) safe(renderPartitions); });
      if (ran) renderRaf = 0;
    }

    function recordProjectTriggerFromEvent(target) {
      const btn = target?.closest?.('button[aria-haspopup="menu"]'), dropRow = btn?.closest?.('[data-sidebar-section-drop-id]');
      const projectId = ga(dropRow, 'data-sidebar-section-drop-id') || '';
      if (!projectId || projectId === 'main-section-header' || projectId === 'standalone') return;
      const ph = qs(dropRow, '[data-testid="project-header"]');
      if (!ph) return;
      host.captureCallbacksFromRow(projectId, dropRow);
      trig = { projectId, projectName: ga(ph, 'data-project-label') || ph.textContent?.trim() || '', triggerId: btn.id || '', ts: Date.now() };
    }

    const isWantMenu = () => Boolean(trig && Date.now() - trig.ts < 2000);
    function scanAddedNodes(added, wantMenu, inject) {
      let needSidebar = false;
      for (let i = 0; i < (added?.length || 0); i++) {
        const n = added[i];
        if (!n || n.nodeType !== 1 || ga(n, 'data-ag-lite-owned') === '1') continue;
        if (wantMenu && (n.matches?.('[role="menu"], .agy-overlay') || qs(n, '[role="menu"], .agy-overlay'))) {
          if (!inject) return true;
          tryInjectIntoNativeMenu(n);
        }
        if (n.matches?.('[data-testid="conversation-list-sidebar"]') || qs(n, '[data-testid="conversation-list-sidebar"]')) {
          if (!inject) return true;
          needSidebar = true;
        }
      }
      return needSidebar;
    }

    function handleDomMutations(mutations) {
      if (destroyed || !enabled) return;
      if (natEl && natEl.isConnected === false) { natEl = null; closeSubmenu(); }
      let needSidebarCheck = false;
      const wantMenu = isWantMenu();
      for (const m of mutations || []) { if (m?.type === 'childList' && scanAddedNodes(m.addedNodes, wantMenu, true)) needSidebarCheck = true; }
      if (needSidebarCheck) scheduleRender(false);
    }

    let winBlurred = false;
    const isPartitionPollPaused = () => Boolean(destroyed || !enabled || doc?.hidden || winBlurred);
    const clearPollInterval = (id) => {
      if (isFn(win?.clearInterval)) win.clearInterval(id);
      else clearInterval(id);
    };
    function stopPoll() {
      if (pollTm) { clearPollInterval(pollTm); pollTm = 0; }
    }
    function runPartitionPollTick() {
      if (isPartitionPollPaused()) { stopPoll(); return; }
      const n = partsArr().length;
      if (obsList?.isConnected && (n === 0 || qs(obsList, '.ag-lite-partitions-root'))) return;
      const listEl = getListEl();
      if (listEl && (obsList !== listEl || (n > 0 && !qs(listEl, '.ag-lite-partitions-root')))) scheduleRender(false);
    }
    function startPoll() {
      if (isPartitionPollPaused()) { stopPoll(); return; }
      if (pollTm) return;
      pollTm = isFn(win?.setInterval) ? win.setInterval(runPartitionPollTick, 8500) : setInterval(runPartitionPollTick, 8500);
      pollTm?.unref?.();
    }

    function init() {
      if (!doc || !win) return;
      if (opts.hasPersistedState && isObj(opts.initialState)) {
        state = normalizePartitionsState(opts.initialState);
        saveLs();
      } else { state = loadState(); }
      if (!enabled) return;

      const onPointerDown = (e) => {
        if (destroyed || !enabled) return;
        const target = e.target;
        recordProjectTriggerFromEvent(target);
        if (menuEl && !menuEl.contains?.(target) && (!subEl || !subEl.contains?.(target))) closeFloatingMenu();
        if (subEl && !subEl.contains?.(target) && !target?.closest?.('.ag-lite-part-menu-item')) closeSubmenu();
      };
      const onKeyDown = (e) => {
        if (destroyed || !enabled) return;
        if (e.key === 'Escape') {
          if (dlgEl) closeDialog(); else if (subEl) closeSubmenu(); else if (menuEl) closeFloatingMenu();
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') recordProjectTriggerFromEvent(e.target);
      };
      const onStorage = (e) => { if (!destroyed && e && e.key === STORAGE_KEY) { state = loadState(); scheduleRender(true); } };
      const onPopState = () => { if (!destroyed && enabled) scheduleRender(false); };
      const onVisOrFocus = (ev) => {
        if (ev?.type === 'blur') { winBlurred = true; stopPoll(); return; }
        if (ev?.type === 'focus') winBlurred = false;
        if (isPartitionPollPaused()) { stopPoll(); return; }
        if (!pollTm) { startPoll(); runPartitionPollTick(); }
      };

      const lsOn = (t, ev, fn, cap) => { on(t, ev, fn, cap); cleanups.push(() => t.removeEventListener?.(ev, fn, cap)); };
      lsOn(doc, 'pointerdown', onPointerDown, true);
      lsOn(doc, 'keydown', onKeyDown, true);
      lsOn(doc, 'visibilitychange', onVisOrFocus);
      lsOn(win, 'storage', onStorage);
      lsOn(win, 'popstate', onPopState);
      lsOn(win, 'focus', onVisOrFocus);
      lsOn(win, 'blur', onVisOrFocus);

      const th = win?.__agLiteTheme || G.__agLiteTheme;
      if (th?.watchTheme) stopThemeWatch = th.watchTheme(doc, win, () => {});

      const MO = win.MutationObserver || G.MutationObserver;
      if (isFn(MO) && doc.body) { bodyMo = new MO(handleDomMutations); bodyMo.observe(doc.body, { childList: true, subtree: true }); }

      startPoll();
      scheduleRender(true);
      requestDiskLoad();
    }

    function sync(nextCfg) {
      if (destroyed) return;
      const cfgObj = isObj(nextCfg) ? nextCfg : {};
      if (isStr(cfgObj.language)) cfgLang = cfgObj.language !== 'auto' ? cfgObj.language : '';
      enabled = cfgObj.projectPartitions !== false && cfgObj.projectPartitions !== 'off';
      if (!enabled) { destroy(); return; }
      startPoll();
      scheduleRender(true);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true; enabled = false; winBlurred = false; editingCid = ''; draggingProj = false; lastSig = ''; lastHideSig = '';
      knownProjectIds.clear(); cancelPendingRaf();
      stopPoll();
      clrToastTms(); diskTm = clrTm(diskTm);
      cancelCloseSub(); closeAllPopups(); closeDialog();
      rmNode(toastEl);
      if (stopThemeWatch) { safe(stopThemeWatch); stopThemeWatch = null; }
      if (bodyMo) { safe(() => bodyMo.disconnect()); bodyMo = null; }
      syncSM(null, null);
      host.dispose();
      while (cleanups.length) safe(cleanups.pop());
      safe(() => docEl()?.removeAttribute?.(ROOT_ATTR));
      rmNode(byId(STYLE_ID));
      rmNode(byId(HIDE_STYLE_ID));
      doc?.querySelectorAll?.('.ag-lite-partitions-root,.ag-lite-part-add-btn,.ag-lite-part-menu-item,.ag-lite-part-menu-sep,.ag-lite-part-popup,.ag-lite-part-dialog-backdrop,.ag-lite-part-toast').forEach((n) => rmNode(n));
    }

    init();

    return {
      sync, destroy, createPartition, renamePartition, deletePartition, movePartition, assignProjectToPartition, reorderProjectInPartition,
      togglePartitionCollapsed, toggleProjectExpanded, tryInjectIntoNativeMenu, recordProjectTriggerFromEvent,
      renderPartitions, applyPersistedState, requestDiskLoad,
      getState: () => JSON.parse(JSON.stringify(state)),
      getStatus: () => ({ status: destroyed ? 'destroyed' : enabled ? 'active' : 'off', mode: enabled ? 'on' : 'off', partitionCount: partsArr().length, assignedCount: Object.keys(p2pObj()).length }),
    };
  }

  function mountProjectPartitions(opts = {}) {
    const win = opts.root || G.window || G;
    if (isFn(win.__agLitePartitions?.destroy)) safe(() => win.__agLitePartitions.destroy());
    const inst = createProjectPartitionsController(opts);
    win.__agLitePartitions = inst;
    return inst;
  }

  const factoryApi = {
    PARTITIONS_CSS, I18N, resolveLang, STORAGE_KEY, STYLE_ID, HIDE_STYLE_ID, ROOT_ATTR,
    normalizeUriKey, parseTsMs, createProjectPartitionsController, mountProjectPartitions,
  };
  G.__agLitePartitionsFactory = factoryApi;
  if (typeof window !== 'undefined') window.__agLitePartitionsFactory = factoryApi;
  if (typeof module === 'object' && module.exports) module.exports = factoryApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
