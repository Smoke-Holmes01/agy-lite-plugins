<div align="center">
  <img src="./assets/logo.svg" width="56" height="56" alt="AGY Lite Plugins Logo" />
  <h1>AGY Lite Plugins</h1>
  <p><strong>专为 Google Antigravity 打造的轻量级、零依赖增强插件 —— 只保留项目分区、归档对话管理、上下文/缓存命中率遥测条与纯 DOM 思考强度滑条。</strong></p>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-blue.svg" alt="License" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D22.0.0-brightgreen.svg" alt="Node.js >= 22" />
    <img src="https://img.shields.io/badge/dependencies-0-success.svg" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/tests-13%20passing-brightgreen.svg" alt="Tests Passing" />
  </p>

  <p><a href="./README.md">English</a> | 简体中文</p>
</div>

<p align="center">
  <img src="./assets/preview.svg" alt="AGY Lite Plugins 界面预览" width="880" />
</p>

---

## 为什么选择 AGY Lite？

完整套件插件往往捆绑了主题美化、壁纸着色器、WebGL/Canvas 特效渲染以及大量扩展模块。如果你只关心日常高频刚需功能，**AGY Lite** 提供了极简纯净的实现：

- **拒绝视觉冗余与高开销**：彻底移除壁纸系统、主题强改、`vial-core` / `crystal-prism`、Canvas 液体循环和常驻 `requestAnimationFrame`，100% 自动跟随 Antigravity 原生浅色/深色主题。
- **零第三方运行时依赖**：基于 Node.js `>=22` 原生标准库与内置 `WebSocket` 运行，无需 `npm install`。
- **独立数据与命名空间**：配置（`config.json`）和分区数据（`project-partitions.json`）独立存放，不修改宿主 ASAR 文件，也不与其他插件冲突。
- **最小化权限与安全注入**：全前端采用纯 DOM/SVG API（零 `innerHTML`），后台仅暴露 3 个校验主帧上下文的 CDP 绑定（`__agLiteSettingCall`、`__agLitePartitionsCall`、`__agLiteMetricsCall`）。

---

## 核心功能

1. **项目分区（`projectPartitions`）**
   - 侧边栏三级结构（`分区 -> 项目 -> 对话`），支持拖拽排序、折叠状态保持与多窗口实时同步。
2. **显示归档对话（`archivedConversations`）**
   - 侧边栏原生风格入口与纯 DOM 弹窗，支持关键字搜索、按项目过滤、排序、分组、取消归档和永久删除。
3. **输入框下方上下文 & 缓存命中率遥测条（`telemetry`）**
   - 输入框下方展示精简胶囊：`Ctx 百分比 · Cache 命中率 · 5h 配额`（悬停 `Ctx` 可查看具体 Token 用量）。
   - 点击胶囊展开明细浮层：三段式上下文构成条（系统与规则 / 对话消息 / 工具输出）、占用 ≥ 80% 时自动提示 `/compact` 快捷填充按钮、输出速率 `TPS` / 首字延迟 `TTFT` / 可点击切换 `最近(Latest)` 与 `平均(Avg)` 的缓存命中率、5h + 周额度窗口以及子代理 Token 统计。
4. **模型推理强度滑条（`effortSlider`）**
   - 模型选择面板内集成纯 DOM/CSS 推理档位滑条，支持按模型记忆上次选择（`effortMemory`）和滑条手感切换（`fast` / `quick` / `full`）。
5. **极简设置浮层（`__agLiteSettings`）**
   - 点击标题栏右上角或遥测卡片齿轮按钮即可开关各模块及切换语言（`auto` / `zh-CN` / `en`），修改原子写入并实时热同步到所有窗口。

---

## 三步快速开始

环境要求：**Node.js >= 22.0.0**，且 Antigravity 已开启 CDP 调试（存在 `DevToolsActivePort`）。

```bash
# 1. 克隆仓库
git clone https://github.com/Smoke-Holmes01/agy-lite-plugins.git
cd agy-lite-plugins

# 2. 安装到 ~/.gemini/config/plugins/agy-lite-plugins 并启动后台守护进程
npm run install:plugin

# 3. 检查安装与运行状态
npm run status
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run install:plugin` | 安装插件文件、初始化配置、注册宿主开关并启动守护进程 |
| `npm run status` | 查看安装目录、当前配置、守护进程 PID 及 CDP 端口状态 |
| `npm test` | 运行全部 5 组自动化测试（`node --test test/*.test.mjs`） |
| `npm run inject` | 单次向当前已打开的 Antigravity 窗口注入前端模块 |
| `npm run remove` | 从当前窗口一键卸载注入节点，恢复原生界面 |
| `npm run uninstall:plugin` | 停止后台并卸载插件（追加 `-- --keep-data` 可保留配置与分区数据） |

---

## 开源协议与致谢

本项目基于 **GPL-3.0-only** 开源协议发布（见 [LICENSE](./LICENSE)）。

基于 `@RMvdesi` 的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 精简重构，并包含来自以下上游项目的 MIT 兼容组件：
- [ATtacK030130/antigrative-dashboard](https://github.com/ATtacK030130/antigrative-dashboard) (`MIT`)
- [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) (`MIT`)

完整版权与第三方声明见 [NOTICE](./NOTICE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
