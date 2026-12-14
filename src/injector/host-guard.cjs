'use strict';

/**
 * Main-frame host page guard injected ahead of feature modules.
 * Prevents injection inside devtools/extension subframes or non-host tabs.
 */
const CHANNEL_MAIN_FRAME_HOST_GUARD = `
if (typeof window === 'undefined' || typeof document === 'undefined') return { skipped: true, reason: 'no-dom' };
if (window.self !== window.top) return { skipped: true, reason: 'subframe' };
try {
  const proto = String(window.location?.protocol || '').toLowerCase();
  const href = String(window.location?.href || '');
  if (proto === 'devtools:' || proto === 'about:' || /^chrome-extension:/i.test(proto)) {
    return { skipped: true, reason: 'unsupported-protocol' };
  }
  const hasHostMarkers = Boolean(
    document.querySelector('[data-testid="pane-titlebar-toolbar"],[data-testid="conversation-list-sidebar"],[data-testid="composer"],[data-testid="agent-input-box"],[data-testid="model-selector-trigger"],[role="textbox"][contenteditable="true"]') ||
    /antigravity/i.test(String(document.title || '')) ||
    /workbench\\.html|vscode-webview|127\\.0\\.0\\.1|localhost/i.test(href)
  );
  if (!hasHostMarkers) return { skipped: true, reason: 'non-host-page' };
} catch {
  return { skipped: true, reason: 'guard-error' };
}
`.trim();

module.exports = {
  CHANNEL_MAIN_FRAME_HOST_GUARD,
};
