import {
  ALLOWED_BINDINGS,
  createCdpHelpers,
  isEligibleTarget,
} from './constants.mjs';

function isDefaultMainContextMeta(meta, mainFrameId) {
  if (!meta || !mainFrameId) return false;
  if (meta.frameId !== mainFrameId) return false;
  if (meta.isDefault !== true) return false;
  if (meta.type && meta.type !== 'default') return false;
  return true;
}

export class SessionRegistry {
  constructor({ cdp = null, onBindingCall = null, onDocumentChanged = null, logger = null } = {}) {
    this.cdp = cdp || createCdpHelpers();
    this.onBindingCall = typeof onBindingCall === 'function' ? onBindingCall : null;
    this.onDocumentChanged = typeof onDocumentChanged === 'function' ? onDocumentChanged : null;
    this.logger = logger || null;
    this.sessions = new Map();
    this._attaching = new Map();
  }

  getEntry(pageId) {
    return this.sessions.get(pageId) || null;
  }

  listEntries() {
    return Array.from(this.sessions.values());
  }

  hasMainDefaultContext(entry) {
    if (!entry?.mainFrameId || !(entry.contextFrames instanceof Map)) return false;
    for (const meta of entry.contextFrames.values()) {
      if (isDefaultMainContextMeta(meta, entry.mainFrameId)) return true;
    }
    return false;
  }

  async ensureMainFrameId(entry, timeoutMs = 2000) {
    if (!entry || entry.session?.closed) return '';
    if (entry.mainFrameId) return entry.mainFrameId;
    try {
      const tree = await entry.session.send('Page.getFrameTree', {}, timeoutMs);
      const fid = String(tree?.frameTree?.frame?.id || '').trim();
      if (fid) entry.mainFrameId = fid;
      return entry.mainFrameId || '';
    } catch {
      return entry.mainFrameId || '';
    }
  }

  async addBindings(entry) {
    if (!entry || entry.session?.closed) return;
    if (entry._bindingsAdded) return;
    for (const name of ALLOWED_BINDINGS) {
      await entry.session.send('Runtime.addBinding', { name }, 4000);
    }
    entry._bindingsAdded = true;
  }

  async attachTarget(target, port) {
    const pageId = String(target?.id || target?.targetId || '').trim();
    if (!pageId || !isEligibleTarget(target)) return null;
    const existing = this.sessions.get(pageId);
    if (existing && !existing.session?.closed) {
      existing.url = target.url || existing.url;
      existing.title = target.title || existing.title;
      return existing;
    }
    if (this._attaching.has(pageId)) return this._attaching.get(pageId);

    const p = (async () => {
      const wsUrl = target.webSocketDebuggerUrl;
      if (!wsUrl) return null;
      let session = null;
      try {
        session = await this.cdp.connectSession(wsUrl, 6000);
        const entry = {
          pageId,
          port,
          wsUrl,
          url: String(target.url || ''),
          title: String(target.title || ''),
          session,
          mainFrameId: '',
          sidebarDocument: 1,
          contextFrames: new Map(),
          _bindingsAdded: false,
          _injectedHashes: Object.create(null),
          _lastConfigHash: '',
          _usageScopeVerified: false,
          _lastTelemetryTouchAt: 0,
        };

        session.on('Runtime.executionContextCreated', (params) => {
          const ctx = params?.context;
          if (!ctx || typeof ctx.id !== 'number') return;
          const frameId = String(ctx.auxData?.frameId || '').trim();
          entry.contextFrames.set(ctx.id, {
            id: ctx.id,
            frameId,
            isDefault: ctx.auxData?.isDefault === true,
            type: ctx.auxData?.type || 'default',
            origin: String(ctx.origin || ''),
          });
        });

        session.on('Runtime.executionContextDestroyed', (params) => {
          if (typeof params?.executionContextId === 'number') {
            entry.contextFrames.delete(params.executionContextId);
          }
        });

        session.on('Runtime.executionContextsCleared', () => {
          entry.contextFrames.clear();
        });

        session.on('Page.frameNavigated', (params) => {
          const frame = params?.frame;
          if (frame && !frame.parentId && frame.id) {
            entry.mainFrameId = String(frame.id);
            entry.url = String(frame.url || entry.url);
            entry.sidebarDocument += 1;
            entry._injectedHashes = Object.create(null);
            entry._lastConfigHash = '';
            try { this.onDocumentChanged?.(entry); } catch {}
          }
        });

        session.on('Page.domContentEventFired', () => {
          entry.sidebarDocument += 1;
          try { this.onDocumentChanged?.(entry); } catch {}
        });

        session.on('Runtime.bindingCalled', (params) => {
          if (this.onBindingCall && params?.name) {
            void Promise.resolve(
              this.onBindingCall(entry, {
                name: params.name,
                payload: params.payload,
                executionContextId: params.executionContextId,
              })
            ).catch((err) => {
              this.logger?.(`[!] binding ${params.name} error: ${err?.message || err}`);
            });
          }
        });

        session.onClose = () => {
          if (this.sessions.get(pageId) === entry) {
            this.sessions.delete(pageId);
          }
        };

        await session.send('Page.enable', {}, 4000);
        await session.send('Runtime.enable', {}, 4000);
        await this.ensureMainFrameId(entry, 3000);
        await this.addBindings(entry);
        this.sessions.set(pageId, entry);
        return entry;
      } catch (err) {
        try { session?.close?.(); } catch {}
        this.logger?.(`[!] attach target ${pageId} failed: ${err?.message || err}`);
        return null;
      }
    })();

    this._attaching.set(pageId, p);
    try {
      return await p;
    } finally {
      this._attaching.delete(pageId);
    }
  }

  detachTarget(pageId) {
    const entry = this.sessions.get(pageId);
    if (!entry) return false;
    this.sessions.delete(pageId);
    try { entry.session?.close?.(); } catch {}
    return true;
  }

  detachAll() {
    for (const pageId of Array.from(this.sessions.keys())) {
      this.detachTarget(pageId);
    }
  }
}
