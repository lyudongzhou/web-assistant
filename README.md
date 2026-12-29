# WebAssistant

**把传统 Web 系统升级为对话驱动的智能前端。**

每个路由页面、原生弹窗与业务浮层都可以成为独立的前端 MCP 工具——AI 负责路由导航、筛选去噪与表单预填，用户在真实界面里核对并确认提交。

---

## 核心特性

- **前端组件即 MCP 工具**：页面与浮层通过 `defineExpose` + JSDoc 直接向 Agent 暴露能力，页面 `router.push` 与 Agent 调度汇入同一个导航真相源（`NavigationController`）。
- **双升级路径（温和 / 颠覆实时可切换）**：
  - **温和升级（老项目零重构）**：保留原有左菜单、路由与原生弹窗/抽屉，4 步接入右下角 `<HostAssistantDock>` 即可上线。
  - **颠覆升级（AI-Native 工作台）**：无菜单意图空间、大屏按需去噪、可拖拽多浮层并发子 MCP（`Shell + Stage + Overlay + Attention Focus` 四层模型）与右侧固定助手栏。
- **三层渐进式 UI 定制与扩展**：
  - **L1 换肤**：覆写 `--wa-*`（Dock）与 `--ov-*`（浮层）CSS Design Tokens，1 分钟切换暗夜/品牌风（内置全站实时「外观定制」实验室，支持一键复制生成的 CSS）。
  - **L2 局部扩展**：`layout="dock" | "sidebar"`、`placement` 与 `#focus` / `#status` 插槽。
  - **L3 无头重写 & 插件化浮层**：直接调用 `useWebAssistant()` 自由绘制任意 UI；浮层通过 `registerOverlayRenderer(kind, Component)` 插件化扩展，不锁死任何 UI 库。
- **可扩展的方法执行策略（`@wa-policy`）**：在 `defineExpose` 方法的 JSDoc 中声明 `@wa-policy read | auto | confirm`（或在 `wc.pages.json` 的 `policies` 注册自定义策略及提示词解释），字典与引用分离——既可放行可自动/批量执行的操作，也能对高敏操作强制要求页面人工确认并在 Dock 中展示策略徽章。
- **可控的回合边界**：支持 `auto` / `act` / `plan` 三档模式、交互式增量计划修订（`revise_plan`）、人工交接步骤校验（`waiting-user`）与可关闭/自动收起的问题确认卡（`ask_user`）。

---

## 🤖 用 AI 编程助手一键接入（Agent Skill）

本仓库内置了标准 Agent Skill：[skills/webassistant-integration/SKILL.md](./skills/webassistant-integration/SKILL.md)，支持 **Claude Code / Cursor / Antigravity / Codex** 等支持 `SKILL.md` 规范的 AI 编程助手。

将 Skill 集成到你的 Agent 后，只需对它说：*「帮我用 WebAssistant 给当前 Vue 项目接入 AI 助手（温和升级模式），并把商品页的编辑弹窗暴露给 AI」*，Agent 会自动完成装包、`defineExpose` 改造、`wc.pages.json` 配置、`wc-analyze` 清单生成、`<HostAssistantDock>` 挂载与代理配置。

### 集成方式

- **方式 A：直接复制到你的项目或全局 Skill 目录**
  ```bash
  # 项目级（Claude Code / Cursor / Antigravity 通用）
  mkdir -p .agents/skills
  cp -r path/to/webassistant/skills/webassistant-integration .agents/skills/

  # 或用户全局目录
  mkdir -p ~/.agents/skills
  cp -r path/to/webassistant/skills/webassistant-integration ~/.agents/skills/
  ```
- **方式 B：通过 `npx skills` 安装（推送到 GitHub 后）**
  ```bash
  npx skills add lyudongzhou/web-assistant --skill webassistant-integration
  ```

---

## 仓库包结构

```text
packages/
├── protocol/         # 跨包协议契约：wc.pages.json / manifest v2 / MCP 契约 / WebSocket 消息（纯类型，零依赖）
├── wc-runtime-core/  # 框架无关运行时内核：NavigationController / 路由表同步 / 服务与事件总线
├── mcp-browser/      # 浏览器内标准 MCP 能力层（框架无关）：切片懒加载 / 零竞态观察缓冲 / WebMCP 适配 / 同源桥
├── wc-runtime-vue/   # Vue 3 实现与对外门面（宿主直连 host-router 桥 / 容器模式）
├── vite-plugin-wc/   # Vite 构建插件（容器/WC 模式按 framework 批次构建）
├── analyzer/         # CLI 工具 wc-analyze：提取 inputSchema 与 paramNames，默认产出精简 manifest + pages/*.json 切片
├── chat-client/      # 前端客户端：<HostAssistantDock>（支持 server / local / both 模式）/ <LocalAgentPanel> / useWebAssistant()
├── agent-server/     # 通用无状态 Agent 网关（支持 --no-manifest 解耦，多业务站点共用同一实例）
└── demo-app/         # 交互式展示站：首页 Canvas 意图空间 / 概念全景 / 工程手册 / 星河数码实战工作台

skills/
└── webassistant-integration/
    └── SKILL.md      # 供 AI 编程助手自动接入 WebAssistant 的标准 Skill
```

---

## 本地快速启动

> 环境要求：Node.js `>= 20`、`pnpm`；在 `packages/agent-server/.env` 中配置模型 API Key（如 `DEEPSEEK_API_KEY`）。

```bash
# 1. 安装依赖并构建共享库
pnpm install
pnpm build:libs

# 2. 启动 Mock API 服务（8080，供 demo-app /api 代理使用）
pnpm preview:ce

# 3. 启动 Agent 后端（3000，推荐 --no-manifest 解耦模式，由浏览器按会话提供能力索引）
pnpm dev:agent -- --no-manifest
# 如需兼容旧版服务端直读 manifest 模式：
# pnpm dev:agent -- --manifest ../demo-app/public/wc/manifest.json

# 4. 启动前端演示站（5173）
pnpm dev
```

> **本地 Agent 接入（无需部署后端）**：将 `<HostAssistantDock agent-provider="local" />`（或 `"both"`）开启后，在 Cursor / Claude 中配置 `@webassistant/mcp-server`（或全局安装后运行 `wa listen`），开启监听并在页面右下角 Dock 点击「连接本地 Agent」即可通过语义工具操控当前页面。

打开浏览器访问 `http://localhost:5173/`：
- **首页**：Canvas 交互粒子星图 + AI 意图入口 + 三大核心模块
- **01 · 概念全景**：Web-MCP 四层架构模型与双升级路径
- **02 · 工程手册**：包安装、老项目 6 步改造、Manifest v2 默认切片、本地 MCP / CLI 接入与无状态服务端部署、样式定制与无头扩展
- **03 · 在线实战**：星河数码店铺后台，实时对比「温和升级（左菜单 + 原生弹窗）」与「颠覆升级（无菜单 + 去噪 + 多浮层子 MCP）」，右上角可打开「外观定制」实时换肤并复制 CSS Token

### 常用开发命令

```bash
pnpm analyze      # 生成 packages/demo-app/public/wc/manifest.json + pages/*.json 切片（加 --inline 输出单文件）
pnpm typecheck    # 全仓 TypeScript / vue-tsc 类型检查
pnpm test         # 运行各核心包单元测试（core / mcp-browser / mcp-server / vue / chat-client / analyzer / agent-server / demo-app）
pnpm build:demo   # 构建可部署的前端静态产物
```

---

## 生产部署与防刷

- 后端 `agent-server` 为无状态 Node.js / Docker 服务（提供 `/ws` 与 `/health`），内置连接数、单 IP 并发、分钟/天级频控、单会话轮数、单条消息字数与 `WS_ALLOWED_ORIGINS` 来源校验。
- 仓库根目录提供 [deploy.sh](./deploy.sh)、[.env.deploy.example](./.env.deploy.example)、[deploy/nginx.conf.example](./deploy/nginx.conf.example) 与 [deploy/Caddyfile.example](./deploy/Caddyfile.example)。
- 完整部署步骤、环境变量与排查见 [docs/DEPLOY.md](./docs/DEPLOY.md) 与在线站点的「工程手册 → 06 Agent 部署与防刷」。

---

## 更多文档

- 架构设计与演进记录：[PROJECT.md](./PROJECT.md)
- 会话与回合边界设计：[docs/agent-session.md](./docs/agent-session.md)
- 部署指南：[docs/DEPLOY.md](./docs/DEPLOY.md)
