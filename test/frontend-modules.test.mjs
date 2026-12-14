import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function createFakeEnv({ dark = true, lang = 'en-US' } = {}) {
  const elementsById = new Map();
  const winListeners = new Map();
  const docListeners = new Map();

  class FakeClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromAttr() {
      const cls = String(this._el._attrs.get('class') || '').trim();
      this._set = new Set(cls ? cls.split(/\s+/) : []);
    }
    _syncToAttr() {
      const s = Array.from(this._set).join(' ');
      if (s) this._el._attrs.set('class', s);
      else this._el._attrs.delete('class');
    }
    add(...names) {
      this._syncFromAttr();
      for (const n of names) if (n) this._set.add(n);
      this._syncToAttr();
    }
    remove(...names) {
      this._syncFromAttr();
      for (const n of names) this._set.delete(n);
      this._syncToAttr();
    }
    toggle(n, force) {
      this._syncFromAttr();
      const on = force !== undefined ? Boolean(force) : !this._set.has(n);
      if (on) this._set.add(n);
      else this._set.delete(n);
      this._syncToAttr();
      return on;
    }
    contains(n) {
      this._syncFromAttr();
      return this._set.has(n);
    }
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.ownerDocument = ownerDocument;
      this.nodeType = 1;
      this._attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.style = {
        setProperty: (k, v) => { this.style[k] = v; },
        removeProperty: (k) => { delete this.style[k]; },
      };
      this.listeners = new Map();
      this.classList = new FakeClassList(this);
      this._textContent = '';
      this.shadowRoot = null;
      this.value = '';
      this.disabled = false;
      this.hidden = false;
      this.title = '';
      this.type = '';
    }
    get id() { return this._attrs.get('id') || ''; }
    set id(v) {
      const prev = this.id;
      if (prev && elementsById.get(prev) === this) elementsById.delete(prev);
      if (v) {
        this._attrs.set('id', String(v));
        elementsById.set(String(v), this);
      } else {
        this._attrs.delete('id');
      }
    }
    get className() { return this._attrs.get('class') || ''; }
    set className(v) {
      if (v) this._attrs.set('class', String(v));
      else this._attrs.delete('class');
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement || cur === doc) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get firstChild() { return this.children[0] || null; }
    get childElementCount() { return this.children.length; }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const arr = this.parentNode.children;
      const idx = arr.indexOf(this);
      return idx >= 0 && idx + 1 < arr.length ? arr[idx + 1] : null;
    }
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this._textContent = String(v ?? '');
      this.children = [];
    }
    setAttribute(k, v) {
      if (k === 'id') { this.id = v; return; }
      this._attrs.set(String(k), String(v));
    }
    getAttribute(k) { return this._attrs.has(String(k)) ? this._attrs.get(String(k)) : null; }
    hasAttribute(k) { return this._attrs.has(String(k)); }
    removeAttribute(k) {
      if (k === 'id') { this.id = ''; return; }
      this._attrs.delete(String(k));
    }
    appendChild(child) {
      if (!child) return child;
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.children.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    attachShadow() {
      const sr = new FakeElement('shadow-root', this.ownerDocument);
      sr.host = this;
      this.shadowRoot = sr;
      return sr;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    dispatchEvent(ev) {
      const event = {
        target: this,
        currentTarget: this,
        stopPropagation() {},
        stopImmediatePropagation() {},
        preventDefault() {},
        ...ev,
      };
      for (const fn of this.listeners.get(event.type) || []) fn(event);
      return true;
    }
    click() {
      this.dispatchEvent({ type: 'click' });
    }
    focus() {}
    getBoundingClientRect() {
      return { left: 100, top: 200, right: 300, bottom: 230, width: 200, height: 30 };
    }
    matches(sel) {
      return matchesSimpleSelector(this, sel);
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const out = [];
      const visit = (node) => {
        for (const ch of node.children) {
          if (matchesSimpleSelector(ch, sel)) out.push(ch);
          visit(ch);
        }
      };
      visit(this);
      return out;
    }
  }

  function matchesAtom(el, atom) {
    const parts = atom.trim();
    if (!parts) return false;
    let rest = parts;
    // Attribute selectors
    const attrs = [];
    rest = rest.replace(/\[([^\]]+)\]/g, (_, inner) => {
      const m = inner.match(/^([A-Za-z0-9_:-]+)(?:\s*(\*?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?$/);
      if (m) attrs.push({ k: m[1], op: m[2] || '', v: m[3] ?? m[4] ?? m[5] ?? '' });
      return '';
    });
    const classes = [];
    rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, c) => { classes.push(c); return ''; });
    let id = '';
    rest = rest.replace(/#([A-Za-z0-9_-]+)/g, (_, i) => { id = i; return ''; });
    const tag = rest.trim().toUpperCase();
    if (tag && el.tagName !== tag) return false;
    if (id && el.id !== id) return false;
    for (const c of classes) if (!el.classList.contains(c)) return false;
    for (const a of attrs) {
      const actual = el.getAttribute(a.k);
      if (!a.op) { if (actual === null) return false; }
      else if (a.op === '*=') { if (actual === null || !actual.includes(a.v)) return false; }
      else if (actual !== a.v) return false;
    }
    return true;
  }

  function matchesSimpleSelector(el, sel) {
    const alts = String(sel || '').split(',').map((s) => s.trim()).filter(Boolean);
    return alts.some((alt) => {
      const tokens = alt.split(/\s+/).filter(Boolean);
      if (tokens.length === 1) return matchesAtom(el, tokens[0]);
      if (!matchesAtom(el, tokens[tokens.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = tokens.length - 2; i >= 0; i -= 1) {
        while (cur && !matchesAtom(cur, tokens[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    });
  }

  const doc = {
    nodeType: 9,
    readyState: 'complete',
    hidden: false,
    title: 'Antigravity - Workspace',
    createElement: (tag) => new FakeElement(tag, doc),
    createElementNS: (_ns, tag) => new FakeElement(tag, doc),
    getElementById: (id) => {
      const hit = elementsById.get(String(id));
      return hit && hit.isConnected ? hit : null;
    },
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    addEventListener: (t, fn) => {
      if (!docListeners.has(t)) docListeners.set(t, new Set());
      docListeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => docListeners.get(t)?.delete(fn),
  };

  doc.documentElement = new FakeElement('html', doc);
  doc.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  doc.head = new FakeElement('head', doc);
  doc.body = new FakeElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  // Mount Antigravity-like toolbar, sidebar, composer, model trigger
  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  const overviewToggle = doc.createElement('button');
  overviewToggle.setAttribute('data-testid', 'toggle-overview-panel');
  toolbar.appendChild(overviewToggle);
  doc.body.appendChild(toolbar);

  const sidebar = doc.createElement('div');
  sidebar.setAttribute('data-testid', 'conversation-list-sidebar');
  doc.body.appendChild(sidebar);

  const composer = doc.createElement('div');
  composer.setAttribute('data-testid', 'composer');
  const textbox = doc.createElement('div');
  textbox.setAttribute('role', 'textbox');
  textbox.setAttribute('contenteditable', 'true');
  composer.appendChild(textbox);
  doc.body.appendChild(composer);

  const lsMap = new Map();
  const win = {
    document: doc,
    top: null,
    self: null,
    innerWidth: 1280,
    innerHeight: 800,
    location: { protocol: 'http:', href: 'http://localhost:3000/' },
    navigator: { language: lang, languages: [lang] },
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k),
    },
    history: { pushState: () => {}, replaceState: () => {} },
    getComputedStyle: () => ({ backgroundColor: dark ? 'rgb(24, 24, 27)' : 'rgb(255, 255, 255)' }),
    matchMedia: () => ({ matches: !dark }),
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => winListeners.get(t)?.delete(fn),
    dispatchEvent: (ev) => {
      for (const fn of winListeners.get(ev.type) || []) fn(ev);
    },
    CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    Event: class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    InputEvent: class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance: { now: () => Date.now() },
  };
  win.top = win;
  win.self = win;
  doc.defaultView = win;

  const sandbox = {
    ...win,
    window: win,
    globalThis: null,
    MutationObserver: class { observe() {} disconnect() {} },
    WeakRef,
    Map,
    Set,
    WeakMap,
    URL,
    Event: win.Event,
    InputEvent: win.InputEvent,
    CustomEvent: win.CustomEvent,
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  return { sandbox, doc, win, textbox, toolbar, sidebar };
}

function loadRel(sandbox, relPath) {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'src', relPath), 'utf8');
  vm.runInContext(src, sandbox, { filename: relPath });
}

test('host-theme detects light/dark and normalizes zh-CN / en locales', () => {
  const { sandbox, doc, win } = createFakeEnv({ dark: false, lang: 'zh-TW' });
  loadRel(sandbox, 'modules/common/host-theme.js');
  const th = sandbox.__agLiteTheme;
  assert.equal(th.isDark(doc, win), false);
  assert.equal(th.resolveLang('auto', doc, win), 'zh-CN');
  assert.equal(th.resolveLang('en-GB', doc, win), 'en');
  assert.equal(th.syncThemeAttr(doc, win), 'light');
  assert.equal(doc.documentElement.getAttribute('data-ag-lite-theme'), 'light');
});

test('telemetry bar mounts below composer, renders 3-slice breakdown + /compact at >=80%, and cleans up on destroy', async () => {
  const { sandbox, doc, textbox } = createFakeEnv({ dark: true, lang: 'en-US' });
  loadRel(sandbox, 'modules/common/host-theme.js');
  loadRel(sandbox, 'modules/telemetry/capsule-skin.js');
  loadRel(sandbox, 'modules/telemetry/side-question-cid.js');
  loadRel(sandbox, 'modules/telemetry/telemetry-speed-card.js');
  loadRel(sandbox, 'modules/telemetry/telemetry-popover-layout.js');
  loadRel(sandbox, 'modules/telemetry/popover-bridge.js');
  loadRel(sandbox, 'modules/telemetry/inline-bar.js');

  const fakeSnap = {
    connection: 'live',
    groups: [
      {
        id: 'claude',
        name: 'Claude / GPT',
        windows: {
          '5h': { available: true, remaining: 0.72, resetAt: new Date(Date.now() + 3600_000).toISOString() },
          weekly: { available: true, remaining: 0.91, resetAt: new Date(Date.now() + 86400_000 * 3).toISOString() },
        },
      },
    ],
    speed: {
      model: 'Claude Sonnet 4.6',
      tps: 68.4,
      ttftSeconds: 0.65,
      latestCacheRate: 0.84,
      avgCacheRate: 0.71,
      context: {
        usedTokens: 170_000,
        maxTokens: 200_000,
        usedFraction: 0.85,
        model: 'Claude Sonnet 4.6',
      },
      transcriptStats: {
        status: 'ready',
        systemTokens: 20_000,
        userTokens: 30_000,
        assistantTokens: 50_000,
        toolTokens: 70_000,
        totalTokens: 170_000,
      },
      taskUsage: {
        subagents: 2,
        loadedSubagents: 2,
        ownTokens: 120_000,
        subagentTokens: 50_000,
        tokens: { totalTokens: 170_000 },
      },
    },
  };

  sandbox.__agLiteMetricsCall = (raw) => {
    const req = JSON.parse(raw);
    queueMicrotask(() => sandbox.__agLiteMetricsResolve(req.id, fakeSnap, null));
  };

  const tel = sandbox.__agLiteTelemetry;
  const st = tel.sync({ telemetry: true, telemetryQuotaMode: 'both', language: 'en' });
  assert.equal(st.mounted, true);

  await new Promise((r) => setTimeout(r, 25));

  const pillBar = doc.getElementById('ag-lite-ext-bar');
  assert.ok(pillBar);
  assert.equal(pillBar.shadowRoot.textContent.includes('(170k/200k)'), false);
  assert.ok(pillBar.shadowRoot.textContent.includes('85%'));
  assert.ok(pillBar.shadowRoot.textContent.includes('84%'));

  const ratios = sandbox.__agLiteTelemetryBridge.computeLayerRatios(fakeSnap.speed);
  assert.ok(ratios);
  assert.ok(Math.abs(ratios.system - 20 / 170) < 1e-6);
  assert.ok(Math.abs(ratios.messages - 80 / 170) < 1e-6);
  assert.ok(Math.abs(ratios.tools - 70 / 170) < 1e-6);

  // Open popover and verify /compact button + Latest/Avg cache toggle
  tel.openPopover(doc);
  const pop = doc.getElementById('ag-lite-telemetry-bar');
  assert.ok(pop);
  const compactBtn = pop.shadowRoot.querySelector('[data-ag-lite-compact="1"]');
  assert.ok(compactBtn, 'Expected /compact button at 85% context usage');

  const speedCard = pop.shadowRoot.querySelector('[data-ag-lite-telemetry-speed-card="1"]');
  assert.ok(speedCard);
  assert.ok(speedCard.textContent.includes('84%'));

  // Toggle cache hit rate cell -> Latest to Avg (71%)
  const cacheBtn = speedCard.querySelector('[role="button"]');
  assert.ok(cacheBtn);
  cacheBtn.click();
  assert.ok(cacheBtn.textContent.includes('71%'));
  assert.ok(pillBar.shadowRoot.textContent.includes('71%'));

  // Trigger /compact
  compactBtn.click();
  assert.equal(textbox.textContent, '/compact');

  // Destroy removes all nodes and timers cleanly
  tel.destroy();
  assert.equal(doc.getElementById('ag-lite-ext-bar'), null);
  assert.equal(doc.getElementById('ag-lite-telemetry-bar'), null);
});

test('settings popover mounts trigger in toolbar, toggles settings, and cleans up cleanly', async () => {
  const { sandbox, doc, toolbar } = createFakeEnv({ dark: false, lang: 'zh-CN' });
  loadRel(sandbox, 'modules/common/host-theme.js');
  loadRel(sandbox, 'modules/settings/settings-popover.js');

  const patches = [];
  sandbox.__agLiteSettingCall = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'patch') patches.push(req.patch);
    queueMicrotask(() => {
      sandbox.__agLiteSettingResolve(req.id, { ok: true, config: { telemetry: false, ...req.patch } }, null);
    });
  };

  const settings = sandbox.__agLiteSettings;
  const st = settings.sync({ telemetry: true, language: 'zh-CN' });
  assert.equal(st.mounted, true);

  const trig = toolbar.querySelector('[data-testid="ag-lite-settings-trigger"]');
  assert.ok(trig);
  assert.ok(trig.style.cssText.includes('no-drag'), 'Trigger button must opt out of Electron titlebar drag region');
  assert.ok(trig.className.includes('hover:bg-secondary'), 'Trigger must keep native hover class');
  assert.equal(trig.style.cssText.includes('background:'), false, 'Inline style must not override hover background');
  assert.equal(trig.nextElementSibling.getAttribute('data-testid'), 'toggle-overview-panel');

  settings.open('telemetry');
  assert.ok(trig.className.includes('bg-secondary') && !trig.className.includes('bg-transparent'));
  const pop = doc.getElementById('ag-lite-settings-popover');
  assert.ok(pop);
  assert.equal(pop.getAttribute('data-ag-lite-light'), '1');

  const telSwitch = pop.shadowRoot.querySelector('[data-setting-key="telemetry"]');
  assert.ok(telSwitch);
  telSwitch.click();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(patches.length, 1);
  assert.equal(patches[0].telemetry, false);

  settings.destroy();
  assert.equal(doc.getElementById('ag-lite-settings-popover'), null);
  assert.equal(toolbar.querySelector('[data-testid="ag-lite-settings-trigger"]'), null);
});

test('effort-slider, partitions, and archived controllers mount and destroy cleanly', () => {
  const { sandbox } = createFakeEnv({ dark: true, lang: 'en-US' });
  loadRel(sandbox, 'modules/common/host-theme.js');
  loadRel(sandbox, 'modules/partitions/partitions-ui.js');
  loadRel(sandbox, 'modules/partitions/partitions-host.js');
  loadRel(sandbox, 'modules/partitions/partitions-client.js');
  loadRel(sandbox, 'modules/archived/archived-ui.js');
  loadRel(sandbox, 'modules/archived/archived-host.js');
  loadRel(sandbox, 'modules/archived/archived-client.js');
  loadRel(sandbox, 'modules/effort-slider/model-sync-helper.js');
  loadRel(sandbox, 'modules/effort-slider/effort-slider-core.js');
  loadRel(sandbox, 'modules/effort-slider/slider-controller.js');

  const partCtrl = sandbox.__agLitePartitionsFactory.mountProjectPartitions({ config: { projectPartitions: true, language: 'en' } });
  const p = partCtrl.createPartition('Backend');
  assert.equal(p.ok, true);
  assert.equal(partCtrl.getState().partitions.length, 1);
  assert.equal(p.partition.name, 'Backend');
  partCtrl.destroy();
  assert.equal(partCtrl.getStatus().status, 'destroyed');

  const archCtrl = sandbox.__agLiteArchivedFactory.mountArchivedConversations({ config: { archivedConversations: true, language: 'en' } });
  assert.equal(archCtrl.getStatus().status, 'mounted');
  archCtrl.destroy();
  assert.equal(archCtrl.getStatus().status, 'destroyed');

  const slider = sandbox.__agLiteEffortSlider;
  const s1 = slider.sync({ effortSlider: true, effortMemory: true, effortMotion: 'quick', language: 'en' });
  assert.equal(s1.enabled, true);
  assert.equal(s1.motion, 'quick');
  assert.equal(s1.mounted, true);
  slider.destroy();
  assert.equal(slider.getState().mounted, false);
});
