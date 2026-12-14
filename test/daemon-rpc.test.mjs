import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  SETTING_BINDING,
  PARTITIONS_BINDING,
  METRICS_BINDING,
  createCdpHelpers,
} from '../src/daemon/constants.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { SessionRegistry } from '../src/daemon/session-registry.mjs';
import { computeMetricsSnapshotSig, buildMetricsBindingReply } from '../src/daemon/metrics-delta.mjs';

const require = createRequire(import.meta.url);
const { createConfigStore } = require('../src/config/store.cjs');

function makeFakeEntry(pageId = 'page-1') {
  const evals = [];
  const contextFrames = new Map();
  contextFrames.set(1, { id: 1, frameId: 'frame-main', isDefault: true, type: 'default' });
  contextFrames.set(2, { id: 2, frameId: 'frame-sub', isDefault: false, type: 'isolated' });
  return {
    pageId,
    mainFrameId: 'frame-main',
    sidebarDocument: 1,
    contextFrames,
    session: {
      closed: false,
      async send(method, params) {
        if (method === 'Runtime.evaluate') evals.push(params.expression);
        return { result: { value: null } };
      },
    },
    evals,
  };
}

test('metrics-delta returns unchanged: true when signature and quotaContext match', () => {
  const snap = {
    connection: 'live',
    quotaContext: { scope: 'local', account: 'a' },
    groups: [{ id: 'gemini', name: 'Gemini', windows: { '5h': { available: true, remaining: 0.9 } } }],
    speed: { tps: 50, context: { usedTokens: 1000, maxTokens: 100000, usedFraction: 0.01 } },
    conversations: [{ id: 'c1', title: 'Test' }],
  };
  const first = buildMetricsBindingReply(snap, { lastSig: '', includeConversations: false });
  assert.ok(first.sig);
  assert.equal(first.conversations.length, 0);

  const unchanged = buildMetricsBindingReply(snap, {
    lastSig: first.sig,
    quotaContext: snap.quotaContext,
    includeConversations: false,
  });
  assert.equal(unchanged.unchanged, true);
  assert.equal(unchanged.sig, first.sig);

  const changedSig = computeMetricsSnapshotSig({
    ...snap,
    speed: { ...snap.speed, tps: 75 },
  }, { includeConversations: false });
  assert.notEqual(changedSig, first.sig);
});

test('RpcDispatcher handles __agLiteSettingCall, __agLitePartitionsCall, and __agLiteMetricsCall and rejects untrusted/unknown calls', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-lite-rpc-'));
  try {
    const cdp = createCdpHelpers(tmpDir);
    const store = createConfigStore({ rootDir: tmpDir });
    store.ensureConfigExists();

    const entry1 = makeFakeEntry('page-1');
    const entry2 = makeFakeEntry('page-2');
    const sessions = new Map([['page-1', entry1], ['page-2', entry2]]);

    const configChangedCalls = [];
    const fakeTel = {
      _customMetricsProvider: true,
      _telemetryInFlight: 0,
      isDisabled: () => cdp.readConfig().telemetry === false,
      releaseIdle: () => {},
      beginActivity: () => {},
      endActivity: () => {},
      ensureMetricsCollector: async () => async () => ({
        connection: 'live',
        groups: [],
        speed: { tps: 42.5, context: { usedTokens: 5000, maxTokens: 200000, usedFraction: 0.025 } },
      }),
    };

    const dispatcher = new RpcDispatcher({
      getCdp: () => cdp,
      sessionRegistry: { sessions },
      telemetrySubsystem: fakeTel,
      onConfigChanged: (cfg) => configChangedCalls.push(cfg),
    });

    // Reject subframe/untrusted context
    const untrusted = await dispatcher.handleBindingCall(entry1, {
      name: SETTING_BINDING,
      payload: JSON.stringify({ id: 's1', action: 'get' }),
      executionContextId: 2,
    });
    assert.equal(untrusted.ok, false);
    assert.equal(untrusted.error, 'untrusted_context');

    // Reject unknown binding
    const unknownBind = await dispatcher.handleBindingCall(entry1, {
      name: '__agPrismUnknownCall',
      payload: '{}',
      executionContextId: 1,
    });
    assert.equal(unknownBind.ok, false);

    // __agLiteSettingCall patch
    const patchRes = await dispatcher.handleBindingCall(entry1, {
      name: SETTING_BINDING,
      payload: JSON.stringify({ id: 's_1', action: 'patch', patch: { language: 'zh-CN', effortMotion: 'full' } }),
      executionContextId: 1,
    });
    assert.equal(patchRes.ok, true);
    assert.equal(patchRes.config.language, 'zh-CN');
    assert.equal(patchRes.config.effortMotion, 'full');
    assert.equal(configChangedCalls.length, 1);
    assert.ok(entry1.evals.some((e) => e.includes('__agLiteSettingResolve') && e.includes('s_1')));

    // __agLitePartitionsCall save broadcasts to entry2 and load reads back
    const partData = {
      version: 1,
      partitions: [{ id: 'p1', name: 'Core', projectIds: ['repo1'] }],
      projectToPartition: { repo1: 'p1' },
      expandedProjects: { repo1: true },
    };
    const saveRes = await dispatcher.handleBindingCall(entry1, {
      name: PARTITIONS_BINDING,
      payload: JSON.stringify({ action: 'save', data: partData }),
      executionContextId: 1,
    });
    assert.equal(saveRes.ok, true);
    assert.ok(entry2.evals.some((e) => e.includes('__agLitePartitions') && e.includes('applyPersistedState')));

    const loadRes = await dispatcher.handleBindingCall(entry2, {
      name: PARTITIONS_BINDING,
      payload: JSON.stringify({ action: 'load' }),
      executionContextId: 1,
    });
    assert.equal(loadRes.ok, true);
    assert.equal(loadRes.data.partitions[0].name, 'Core');

    // __agLiteMetricsCall snapshot & invalid action
    const metRes = await dispatcher.handleBindingCall(entry1, {
      name: METRICS_BINDING,
      payload: JSON.stringify({ id: 'm_1', action: 'snapshot' }),
      executionContextId: 1,
    });
    assert.equal(metRes.connection, 'live');
    assert.equal(metRes.speed.tps, 42.5);
    assert.ok(entry1.evals.some((e) => e.includes('__agLiteMetricsResolve') && e.includes('m_1')));

    const badMet = await dispatcher.handleBindingCall(entry1, {
      name: METRICS_BINDING,
      payload: JSON.stringify({ id: 'm_2', action: 'drop_database' }),
      executionContextId: 1,
    });
    assert.equal(badMet.ok, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SessionRegistry attaches using CdpSession.on(method, cb) and onClose without requiring EventEmitter.once', async () => {
  const listeners = new Map();
  const calls = [];
  const bindingCalls = [];
  let docChangedCount = 0;

  const fakeSession = {
    closed: false,
    onClose: null,
    on(method, cb) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(cb);
    },
    async send(method, params) {
      calls.push({ method, params });
      if (method === 'Page.getFrameTree') {
        return { frameTree: { frame: { id: 'main-frame-1' } } };
      }
      return {};
    },
    close() {
      this.closed = true;
      this.onClose?.();
    },
  };

  const registry = new SessionRegistry({
    cdp: {
      connectSession: async () => fakeSession,
    },
    onBindingCall: (entry, call) => bindingCalls.push({ pageId: entry.pageId, call }),
    onDocumentChanged: () => { docChangedCount += 1; },
  });

  const target = {
    id: 'page-abc',
    type: 'page',
    url: 'http://127.0.0.1:52534/c/demo',
    title: 'Demo - Antigravity',
    webSocketDebuggerUrl: 'ws://127.0.0.1:52531/devtools/page/page-abc',
  };

  const entry = await registry.attachTarget(target, 52531);
  assert.ok(entry);
  assert.equal(entry.mainFrameId, 'main-frame-1');
  assert.equal(registry.listEntries().length, 1);

  for (const cb of listeners.get('Runtime.executionContextCreated') || []) {
    cb({ context: { id: 7, auxData: { frameId: 'main-frame-1', isDefault: true, type: 'default' }, origin: 'http://127.0.0.1:52534' } });
  }
  assert.equal(registry.hasMainDefaultContext(entry), true);

  for (const cb of listeners.get('Runtime.bindingCalled') || []) {
    cb({ name: SETTING_BINDING, payload: '{"id":"s1","action":"get"}', executionContextId: 7 });
  }
  assert.equal(bindingCalls.length, 1);
  assert.equal(bindingCalls[0].pageId, 'page-abc');

  for (const cb of listeners.get('Page.domContentEventFired') || []) {
    cb({});
  }
  assert.equal(docChangedCount, 1);

  fakeSession.close();
  assert.equal(registry.listEntries().length, 0);
});
