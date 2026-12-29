---
name: webassistant-integration
description: Integrate WebAssistant (Web-MCP Runtime) into a Vue 3 web application and deploy agent-server. Use when the user wants to turn existing Vue pages/dialogs into UI-bearing MCP tools, add an AI assistant dock or sidebar, customize dock/overlay styling or headless UI, generate manifest.json with wc-analyze, or configure agent-server with Nginx WebSocket proxy and rate limiting.
---

# WebAssistant (Web-MCP) 接入与扩展指南

将现有或新建的 Vue 3 Web 应用升级为「带 UI 的 MCP（Web-MCP）」，让 AI Agent 直接驱动真实路由、表单、原生弹窗或并发多浮层，同时将最终确认与提交交还给人类。

---

## 第一步：与用户确认升级路径与接入形态

动手改代码前，先确认以下两点（如果用户未说明，默认采用 **路径 A · 温和升级**）：

1. **升级路径**
   - **路径 A（温和升级 / 老项目推荐）**：保留原有左侧菜单、路由与页面原生弹窗（如 `el-dialog` / `el-drawer`），零重构接入，仅在右下角挂载 `<HostAssistantDock>`。
   - **路径 B（颠覆升级 / AI-Native 新项目）**：收起传统菜单，支持大屏按需去噪 + 可拖拽多浮层子 MCP（`OverlayHost` + `overlayRegistry`）+ 双向注意力焦点 + 右侧固定侧边栏。
2. **UI 定制层级**
   - **L1（换肤）**：覆写 `--wa-*`（Dock）与 `--ov-*`（浮层）CSS Design Tokens。
   - **L2（局部扩展）**：通过 `layout="dock" | "sidebar"`、`placement` 与 `#focus` / `#status` 插槽扩展。
   - **L3（无头重写）**：直接调用 `useWebAssistant()`，用宿主自己的组件（如 Cmd+K 命令面板）完全重写对话 UI。

---

## 第二步：安装依赖

```bash
# 前端宿主项目
pnpm add @webassistant/wc-runtime-vue @webassistant/chat-client
pnpm add -D @webassistant/analyzer
```

> 若在 monorepo 内部开发，使用 `workspace:*` 依赖。

---

## 第三步：在业务页面暴露可调用能力（`defineExpose`）

**核心原则**：AI 只做「打开、筛选、去噪、算好并预填」，**涉及写库/改价/退款/发布的最终提交永远由人类点击**。

1. 在需要被 AI 操作的 Vue 页面（`<script setup lang="ts">`）中编写业务方法并 `defineExpose`；
2. **每个暴露的方法必须写清晰的中文 JSDoc 注释**，说明作用与参数含义（`wc-analyze` 会静态提取这些注释写入 `manifest.json` 供 LLM 理解）；
3. 顶部建议加 `<!-- @description ... -->` 描述页面职责；
4. 若需要让 AI 感知页面当前状态（如筛选条件、当前选中项、弹窗开闭状态），通过 `reportData(key, snapshot)` 上报。

```vue
<template>
  <!-- @description 商品与库存管理：支持筛选与改价补货原生弹窗 -->
  ...
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'

const dialogOpen = ref(false)
const form = reactive({ productName: '', price: 0, stock: 0 })

/** 打开商品改价补货原生弹窗并预填参数（只预填，由人工点击确认生效） */
function openEditDialog(preset: { productName: string; price?: number; stock?: number }) {
  Object.assign(form, preset)
  dialogOpen.value = true
  return { ui: 'native-dialog', open: true, form: { ...form } }
}

defineExpose({ openEditDialog })
</script>
```

---

## 第四步：配置 `wc.pages.json` 与两级 Markdown 规则并生成 Manifest

1. 在前端项目根目录创建 `wc.pages.json`（宿主直连模式无需配置 `container`）。
   **规则文档支持两级挂载（并非只能写一个 `domain.md`）**：
   - **全局级 `rules`**（`manifest.rules`）：全站生效；支持写单个文件、多个文件、**整个目录**（如 `"rules/"`，自动收集目录下所有 `.md`）或 `{ name, content }` 内联对象；
   - **页面/组件级 `pages[].rules`**（`manifest.pages[].rules`）：**每个页面/组件都可以挂载自己专属的 `.md` 文档**（文件或目录均可），**仅在该页面激活时注入给 Agent**，避免无关页面规则污染上下文；
   - Markdown 顶部支持可选 YAML frontmatter（`name` / `disabled: true` 临时关闭）。

```json
{
  "framework": "vue",
  "rules": ["rules/"],
  "policies": {
    "batch-auto": {
      "label": "批量自动",
      "prompt": "允许针对筛选结果连续批量调用，无需逐条确认，完成后汇总变更清单。"
    }
  },
  "pages": [
    {
      "name": "ProductList",
      "tag": "product-list",
      "path": "/products",
      "title": "商品与库存管理",
      "component": "src/pages/ProductList.vue",
      "rules": ["src/pages/ProductList.md"]
    }
  ]
}
```

2. 在全局 `rules/` 目录或各页面同级 `.md` 文件中沉淀业务规则（如 VIP 补偿标准、大促预算上限、页面专属字段校验说明等），`wc-analyze` 会自动把它们分别内联到 `manifest.rules` 与 `manifest.pages[].rules`。
   - **方法执行策略（`@wa-policy`）**：在 `defineExpose` 方法的 JSDoc 中标注 `@wa-policy read`（只读）、`@wa-policy auto`（允许自动/批量执行）或 `@wa-policy confirm`（仅预填、必须人工确认）；也可在 `wc.pages.json` 的 `policies` 中扩展自定义策略（定义 `label`、`prompt`、`requiresUserConfirmation`、`resultHint`），或用 `pages[].methodPolicies` 在配置层覆盖老页面方法。
   - **路由匹配提示**：`wc.pages.json` 中的 `name` 优先匹配宿主路由的 `name`；若宿主路由未写 `name`（或使用非 `vue-router` 适配器），运行时会自动按 `path` 兜底匹配，因此请确保 `path`（含 `:id` 动态参数段）与宿主真实路由一致。
3. 在 `package.json` 添加分析脚本并执行：

```json
{
  "scripts": {
    "analyze": "mkdir -p public/wc && wc-analyze --config wc.pages.json --out public/wc/manifest.json"
  }
}
```

```bash
pnpm analyze
```

> ⚠️ **每次新增或修改页面的 `defineExpose` 方法签名或注释后，必须重新执行 `pnpm analyze` 刷新 `public/wc/manifest.json` 与 `public/wc/pages/*.json` 切片**（`wc-analyze` 默认输出精简索引 + 按页切片，并自动提取 `inputSchema`/`paramNames`；如需单文件可追加 `--inline`）。

---

## 第五步：引入样式并挂载 `<HostAssistantDock>` 或无头 `useWebAssistant()`

> ⚠️ **必做（漏掉会无样式）**：在前端入口 `src/main.ts` 中显式引入组件库样式：
> ```ts
> import '@webassistant/chat-client/style.css'
> ```

### 方式 1：开箱即用 `<HostAssistantDock>`（推荐）

在根布局组件（如 `App.vue` 与 `<RouterView />` 并列）挂载。通过 `agent-provider` 选择接入模式：
- `agent-provider="server"`（默认）：仅连服务端 `agent-server`（推荐带 `--no-manifest` 启动）；
- `agent-provider="local"`：仅本地 Agent 模式（无需后端，搭配 `@webassistant/mcp-server` 的 MCP 或 `wa` CLI，在页面 Dock 点击「连接本地 Agent」接入）；
- `agent-provider="both"`：同时支持本地与在线对话，本地连接成功后自动最小化为胶囊，可随时断开或切换。

```vue
<template>
  <HostAssistantDock
    :create-runtime="createRuntime"
    :services="services"
    ws-base="/ws"
    agent-provider="both"
    layout="dock"
    title="AI 助手"
    placeholder="直接说你想查什么，或帮我预填某个表单…"
  />
</template>

<script setup lang="ts">
import { getCurrentInstance } from 'vue'
import { useRouter } from 'vue-router'
import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
import { HostAssistantDock } from '@webassistant/chat-client'

const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const services = { /* request / getToken / state 等框架无关服务 */ }
const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })
</script>
```

> 💡 **路由匹配说明（Vue Router v4 / v5 与无 `name` 路由）**：
> - `@webassistant/wc-runtime-vue` 同时支持 `vue-router` v4 与 v5；
> - 宿主路由优先按 `wc.pages.json` 中的 `name` 匹配；若老项目路由表只配了 `path` 没配 `name`，运行时会自动按 `path` 兜底校验与跳转（但仍建议保持 `wc.pages.json` 的 `path` 与宿主路由一致）。

### 方式 1B：非 `vue-router` 宿主（如 Framework7 移动端 / 自定义 Tab 路由）

若宿主不使用 `vue-router`（例如移动端使用 Framework7 独立路由），可传入 `routerAdapter` + `pageRegistry`：

```ts
import {
  createVueHostRuntimeBinding,
  createPageExposeRegistry,
  type HostRouterAdapter,
} from '@webassistant/wc-runtime-vue/host-router'

export const pageRegistry = createPageExposeRegistry()

const routerAdapter: HostRouterAdapter = {
  getCurrent: () => {
    const r = f7.views.main?.router?.currentRoute
    return r ? { path: r.path, params: r.params, query: r.query } : null
  },
  hasRoute: (route) => f7.routes.some((r) => r.path === route.path),
  navigate: (loc, replace) => {
    f7.views.main?.router?.navigate(loc.path, { reloadCurrent: replace })
  },
  subscribe: ({ onAfter }) => {
    const handler = (page: any) => onAfter({ path: page.route.path, params: page.route.params, query: page.route.query })
    f7.on('pageAfterIn', handler)
    return () => f7.off('pageAfterIn', handler)
  },
}

const { createRuntime } = createVueHostRuntimeBinding({ routerAdapter, pageRegistry, app, services })
```

页面组件在 `onMounted` 时将暴露方法登记到 `pageRegistry`（替代 `vue-router` 的 `matched.instances`），卸载时注销即可：

```ts
onMounted(() => {
  const unregister = pageRegistry.register('transaction-list', { filterTransactions })
  onUnmounted(unregister)
})
```

### 方式 2：L1 CSS Token 换肤

直接覆写 `:root` 下的 `--wa-*`（Dock）与 `--ov-*`（浮层）变量，无需修改组件源码：

```css
:root {
  --wa-primary: #38bdf8;
  --wa-panel-bg: rgba(15, 23, 42, 0.94);
  --wa-head-bg: rgba(30, 41, 59, 0.85);
  --wa-input-bar-bg: rgba(15, 23, 42, 0.88);
  --wa-input-bg: #1e293b;
  --wa-text: #f1f5f9;
  --wa-radius-lg: 20px;
  --wa-dock-width: 440px;

  --ov-bg: rgba(15, 23, 42, 0.94);
  --ov-focus-border: #38bdf8;
  --ov-radius: 16px;
}
```

### 方式 3：L3 无头重写（`useWebAssistant()`）

```ts
import { useWebAssistant } from '@webassistant/chat-client'

const { messages, loading, plan, ask, send, confirmPlan, cancelPlan, dismissAsk } = useWebAssistant({
  wsBase: '/ws',
  createRuntime,
  services,
})
```

### 自定义全局 Shell MCP（任意页面均可调用，无需在每个页面重复 `defineExpose`）

1. 在 `wc.pages.json` 添加顶级 `"shell": { "component": "src/layout/AppShell.vue" }`，并在 `AppShell.vue` 中 `defineExpose` 全局方法（`wc-analyze` 只解析一次写入 `manifest.shell.exposes`）；
2. 在 `createVueHostRuntimeBinding` 中传入 `shellMethods`：

```ts
const { createRuntime } = createVueHostRuntimeBinding({
  router,
  app,
  services,
  shellMethods: {
    setLayoutMode: (mode) => switchLayoutMode(mode),
    setTheme: (patch) => setTheme(patch),
    switchTenant: (id) => tenantStore.switch(id),
  },
})
```

### 多浮层子 MCP 扩展（路径 B）

浮层宿主属于业务代码，可用任意 UI 库实现。推荐通过注册表模式解耦新浮层类型：

```ts
import { registerOverlayRenderer } from './mcp/overlayRegistry'
import AuditApprovalCard from './components/AuditApprovalCard.vue'

registerOverlayRenderer('audit-approval', AuditApprovalCard)
```

---

## 第六步：配置 Vite 代理与启动 `agent-server`

1. 在 `vite.config.ts` 中代理 `/ws` 到 `agent-server`（默认端口 `3000`）：

```ts
server: {
  proxy: {
    '/ws': {
      target: 'ws://localhost:3000',
      ws: true,
    },
  },
}
```

2. 启动 `agent-server`（至少提供模型 API Key，如 `DEEPSEEK_API_KEY`）：

```bash
# 方式 A：外部项目推荐使用 Docker 容器启动（挂载本地 manifest 或通过 URL 拉取）
docker run -d --name wa-agent -p 3000:3000 \
  -e DEEPSEEK_API_KEY=你的Key \
  -v /你的项目路径/public/wc/manifest.json:/app/manifest.json:ro \
  -e MANIFEST_PATH=/app/manifest.json \
  agent-server:latest

# 或远程 URL 模式（前端刷新 manifest 无需重启容器）
docker run -d --name wa-agent -p 3000:3000 \
  -e DEEPSEEK_API_KEY=你的Key \
  -e MANIFEST_URL=http://host.docker.internal:5173/wc/manifest.json \
  agent-server:latest

# 方式 B：在 web-assistant monorepo 内直接开发启动
pnpm dev:agent -- --manifest ../demo-app/public/wc/manifest.json
```

---

## 第七步：生产部署与公网防刷检查清单

- **WebSocket 反代（Nginx）**：`/ws` 必须携带 `Upgrade` / `Connection "upgrade"`，且 `proxy_read_timeout >= 300s`（避免 60s 默认超时断连）。
- **跨域来源白名单**：生产环境设置 `WS_ALLOWED_ORIGINS=https://your-domain.com`（避免 403 拒绝握手）。
- **防刷限流兜底**：配置 `CHAT_RATE_LIMIT_PER_MIN`、`CHAT_RATE_LIMIT_PER_DAY`、`SESSION_MAX_TURNS`、`MAX_CONN_PER_IP`，并在 Nginx 层配合 `limit_conn`。
- **健康检查**：使用 `GET /health` 探活。
- **验证清单**：
  1. `public/wc/manifest.json` 已包含最新暴露的方法与参数描述；
  2. 浏览器 DevTools Network 中 `/ws` 握手返回 `101 Switching Protocols`；
  3. 对话触发 `render` 路由跳转与 `call_page_method` 预填均正常，且未自动触发高危提交动作。
