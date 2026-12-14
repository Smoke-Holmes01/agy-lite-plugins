# Third-Party Open Source Notices & Upstream Credits

> **Non-Affiliation & Trademark Disclaimer**
>
> **AGY Lite Plugins is an independent open-source derivative project and is not affiliated with or endorsed by Google LLC.**
> "Antigravity" and "Google" are trademarks or product names of Google LLC, referenced solely for descriptive compatibility purposes.

---

## 1. Primary Upstream Project (`GPL-3.0-only`)

### `RMvdesi/obsidian-prism`
- **Repository**: <https://github.com/RMvdesi/obsidian-prism>
- **Copyright**: `Copyright (C) 2026 RMvdesi`
- **License**: GNU General Public License v3.0 (`GPL-3.0-only`)
- **Modification Date**: 2026-12-14
- **Scope in AGY Lite Plugins**: Architectural foundation for CDP injection daemon, Project Partitions (`vendor/project-partitions/`), Archived Conversations (`vendor/archived-conversations/`), Telemetry Bar (`pulse-vial-bridge.js` simplified to bar-only), Reasoning Effort Slider wrapper, and Node CLI installer utilities.

---

## 2. Absorbed MIT-Licensed Upstream Components

### 2.1 `ATtacK030130/antigrative-dashboard` (`v0.9.1`)
- **Repository**: <https://github.com/ATtacK030130/antigrative-dashboard>
- **Copyright**: `Copyright (c) 2026 AG Pulse contributors`
- **Original License**: MIT License (compatible with `GPL-3.0-only`)
- **Scope**: Absorbed and adapted in `vendor/pulse-dashboard/` and `src/modules/telemetry/` for live token throughput (TPS / TTFT), cache hit rate telemetry, context window estimation, dual-window (`5h` / weekly) model quota collection, and Swarm/subagent token attribution.

### 2.2 `LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`
- **Repository**: <https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider>
- **Copyright**: `Copyright (c) 2026 月上寒 (LLYSH-HANNARI)`
- **Original License**: MIT License (compatible with `GPL-3.0-only`)
- **Scope**: Absorbed in `src/modules/effort-slider/` for interactive reasoning effort slider inside the model selector menu and per-model effort memory.

---

## 3. Preserved Upstream MIT License Text

```text
MIT License

Copyright (c) 2026 AG Pulse contributors (antigrative-dashboard)
Copyright (c) 2026 月上寒 / LLYSH-HANNARI (antigravity-Codex-Claude-effort-slider)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
