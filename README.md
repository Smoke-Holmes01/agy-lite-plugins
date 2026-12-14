<div align="center">
  <img src="./assets/logo.svg" width="56" height="56" alt="AGY Lite Plugins Logo" />
  <h1>AGY Lite Plugins</h1>
  <p><strong>A lightweight, zero-dependency productivity suite for Google Antigravity — workspace partitions, archive manager, context &amp; cache telemetry bar, and pure-DOM reasoning effort slider.</strong></p>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-blue.svg" alt="License" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D22.0.0-brightgreen.svg" alt="Node.js >= 22" />
    <img src="https://img.shields.io/badge/dependencies-0-success.svg" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/tests-13%20passing-brightgreen.svg" alt="Tests Passing" />
  </p>

  <p>English | <a href="./README.zh-CN.md">简体中文</a></p>
</div>

<p align="center">
  <img src="./assets/preview.svg" alt="AGY Lite Plugins UI Preview" width="880" />
</p>

---

## Why AGY Lite?

Full-featured Antigravity extensions often bundle custom theme engines, wallpaper shaders, WebGL sliders, Canvas vials, and external analytics daemons. **AGY Lite** keeps only the four daily workflow essentials and strips everything heavy:

- **Zero UI bloat**: No WebGL, no Canvas fluid loops, no `requestAnimationFrame` telemetry loops, and no wallpaper/theme overrides — follows Antigravity's native Light/Dark theme automatically.
- **Zero external dependencies**: Pure Node.js `>=22` (standard library + built-in `WebSocket`) — no `npm install` required.
- **Completely isolated state**: Uses its own `agLite` namespace, `config.json`, and `project-partitions.json` without touching host ASAR bundles or sibling plugin configs.
- **Minimal attack surface**: All DOM writes avoid `innerHTML`, telemetry sanitizes secrets, and CDP attaches only three main-frame-verified bindings (`__agLiteSettingCall`, `__agLitePartitionsCall`, `__agLiteMetricsCall`).

---

## Features

1. **Project Partitions (`projectPartitions`)**
   - 3-level sidebar hierarchy (`Partition -> Project -> Conversations`) with drag-and-drop project reordering, collapse memory, and instant multi-window sync.
2. **Archived Conversations (`archivedConversations`)**
   - Native-styled sidebar button and pure-DOM modal for searching, filtering by project, sorting, grouping, unarchiving, or permanently deleting archived threads.
3. **Context & Cache Telemetry Bar (`telemetry`)**
   - Compact capsule below the composer displaying **Context %**, **Cache Hit Rate %**, and **Quota Headroom %** (`5h`, plus optional weekly window).
   - Click the capsule to open a compact popover with a **3-slice breakdown** (`System & Rules`, `Messages`, `Tool Output`), a **`/compact` quick trigger** at `>= 80%` usage, **TPS / TTFT / clickable Latest-Avg cache rate**, **5h + weekly quota headroom**, and **subagent token totals**.
4. **Reasoning Effort Slider (`effortSlider`)**
   - Pure-DOM/CSS reasoning tier slider integrated inside Antigravity's model selector menu, with per-model effort memory (`effortMemory`) and selectable motion curves (`fast`, `quick`, `full`).
5. **Minimal Settings Popover (`__agLiteSettings`)**
   - Accessed from the top-right titlebar toolbar icon or the telemetry popover gear button. Toggle modules live or switch `auto` / `zh-CN` / `en` UI languages with atomic disk persistence.

---

## Quick Start (3 Steps)

Requirements: **Node.js >= 22.0.0** and Antigravity launched with CDP debugging enabled (e.g. `DevToolsActivePort`).

```bash
# 1. Clone the repository
git clone https://github.com/Smoke-Holmes01/agy-lite-plugins.git
cd agy-lite-plugins

# 2. Install into ~/.gemini/config/plugins/agy-lite-plugins and start background daemon
npm run install:plugin

# 3. Verify daemon & live attachment status
npm run status
```

### Common Commands

| Command | Purpose |
| --- | --- |
| `npm run install:plugin` | Install runtime files, create `config.json`, register host plugin, start sidecar daemon |
| `npm run status` | Inspect installation status, active configuration, daemon PID, and CDP port |
| `npm test` | Run all 5 automated test suites (`node --test test/*.test.mjs`) |
| `npm run inject` | One-shot manual injection into open Antigravity CDP targets |
| `npm run remove` | Remove injected DOM/listeners cleanly from open Antigravity windows |
| `npm run uninstall:plugin` | Stop daemon and uninstall plugin (pass `-- --keep-data` to preserve config & partitions) |

---

## Configuration (`config.json`)

Managed via the in-app settings popover or edited directly in `~/.gemini/config/plugins/agy-lite-plugins/config.json`:

| Key | Default | Description |
| --- | --- | --- |
| `language` | `'auto'` | UI language (`'auto'`, `'zh-CN'`, `'en'`) |
| `projectPartitions` | `true` | Enable 3-level sidebar project partitions |
| `archivedConversations` | `true` | Enable sidebar archive button & modal |
| `telemetry` | `true` | Enable composer context & cache capsule bar |
| `telemetryQuotaMode` | `'compact'` | Capsule quota mode (`'compact'` = 5h, `'both'` = 5h + weekly) |
| `telemetryMetrics` | `''` | Popover metric filter (`'tps,ttft,cache'` when customized) |
| `telemetryCardOrder` | `''` | Popover section order (`'context,speed,quota,subagents'`) |
| `effortSlider` | `true` | Enable pure-DOM effort tier slider in model selector |
| `effortMemory` | `true` | Remember last selected reasoning effort per model |
| `effortMotion` | `'fast'` | Slider motion preset (`'fast'`, `'quick'`, `'full'`) |

---

## Architecture Overview

```text
agy-lite-plugins/
├── src/config/          # Schema validation & atomic config/partitions store
├── src/cdp/             # Zero-dep WebSocket CDP client & main-page target filter
├── src/injector/        # Main-frame host guard & per-feature bundle builder
├── src/modules/
│   ├── common/          # Native light/dark theme & locale observer
│   ├── partitions/      # Project partitions UI, host bridge & controller
│   ├── archived/        # Archived conversations manager
│   ├── telemetry/       # Composer capsule bar, 3-slice popover & speed card
│   ├── effort-slider/   # Pure-DOM reasoning effort slider & model sync
│   └── settings/        # Shadow DOM toolbar trigger & minimal settings popover
├── src/daemon/          # CDP session registry, RPC dispatcher & telemetry cache
├── sidecars/daemon/     # Background sidecar entrypoint & manifest
├── tools/               # Node CLI installer / status / uninstaller
└── test/                # Automated Node test suites (config, builder, DOM, RPC, CLI)
```

---

## License & Upstream Attributions

Licensed under **GPL-3.0-only** ([LICENSE](./LICENSE)).

Derived from [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by `@RMvdesi` (`GPL-3.0-only`), with MIT-licensed components originally authored by:
- [ATtacK030130/antigrative-dashboard](https://github.com/ATtacK030130/antigrative-dashboard) (`MIT`)
- [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) (`MIT`)

Full attribution texts and third-party license notices are included in [NOTICE](./NOTICE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
