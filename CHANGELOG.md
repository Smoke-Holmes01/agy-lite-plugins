# Changelog

## v1.0.0 (2026-12-14)

### Features
- **Project Partitions (`projectPartitions`)**: 3-level sidebar organization (`Partition -> Project -> Conversations`), drag-and-drop sorting, atomic `project-partitions.json` persistence, and multi-window sync.
- **Archived Conversations (`archivedConversations`)**: Pure-DOM sidebar trigger and search/filter/group modal with unarchive and permanent delete actions.
- **Context & Cache Telemetry Bar (`telemetry`)**: Lightweight composer capsule displaying context %, cache hit rate % (with hover token totals), and quota headroom; expandable popover with 3-slice context breakdown (`System & Rules`, `Messages`, `Tool Output`), `/compact` quick fill at >= 80%, TPS / TTFT / clickable Latest-Avg cache rate, 5h + weekly quota bars, and subagent token totals.
- **Reasoning Effort Slider (`effortSlider`)**: Pure-DOM/CSS slider inside the Antigravity model selector menu with per-model effort memory and configurable motion presets (`fast` / `quick` / `full`).
- **Minimal Settings Popover**: Titlebar trigger button following native circular hover styles and `-webkit-app-region: no-drag`, Shadow DOM settings popover with automatic Light/Dark theme tracking and `auto` / `zh-CN` / `en` localization.

### Engineering & Verification
- Zero runtime `node_modules` dependencies (Node.js `>=22.0.0`).
- Zero `innerHTML` / `outerHTML` / `insertAdjacentHTML`, zero WebGL / Canvas / `getContext(`.
- 13/13 automated tests passing across config store, module builder, static hygiene, fake DOM UI, daemon RPC, and isolated CLI installer suites.
