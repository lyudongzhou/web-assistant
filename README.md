# WebAssistant

**前端不是退场了，而是从「给人点击的界面」，进化为「人机共享的语义层」。**

在软件系统里，后端沉淀实现——数据一致性、事务与权限底线；前端沉淀语义——离用户最近的业务语言、流转路径与决策边界。产品经理如今已经能用 AI 直接画出界面原型，但面向 AI 的前端语义基础设施依然停留在半传统阶段。

WebAssistant 正在为这一层做探索：把沉淀在界面里的业务直觉、流程与边界，变成 **AI 能理解、人能掌控** 的协作空间。

---

## 核心理念

- **界面即语义（Self-Describing UI）**：不再绕过界面在黑盒里猜接口，也不再模拟人眼脆弱地盲点像素。每个页面与交互区块都自带清晰语义，人与 AI 共享同一份视觉与业务真相源。
- **克制的上下文秩序（Progressive Context）**：复杂系统不能把所有能力一股脑塞进对话窗口。语义随浏览路径逐层展开，并通过共享注意力焦点消除多任务并行时的指向歧义。
- **分级的人机权责（Graded Autonomy）**：浏览查询与低风险批量任务可以顺滑自动完成，信息不足时主动追问，而涉及资金、发布与不可逆变更的关键决策始终由人在界面里核对拍板。
- **两条演进路径，同一套底座（Evolution & Reinvention）**：
  - **保守升级**：完整保留老系统的菜单、路由与原生表单弹窗，零重构长出 AI 副驾驶。
  - **颠覆重构**：弱化静态菜单树，以意图入口、按需去噪与并发任务浮层重塑 AI-Native 工作台。

> 「后端定义系统的能力上限，前端决定人机协作的信任上限。」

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
- **首页**：Canvas 交互粒子星图 + AI 意图入口 + 理念/工程手册入口与 `ezBookkeeping` 双形态在线演示
- **01 · 理念探索**：前端语义层、克制的上下文秩序、双演进路径与分级人机权责
- **02 · 工程手册**：包安装、老项目接入、Manifest v2 与 `@wa-policy` 策略、本地 MCP / CLI 与服务端部署、样式定制与无头扩展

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
