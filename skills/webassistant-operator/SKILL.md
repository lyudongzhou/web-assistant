---
name: webassistant-operator
description: 操作已接入 WebAssistant 的业务系统（支持 MCP 与 wa CLI 两种方式），约束 Agent 先进入按需监听模式、严格遵守业务安全红线（仅预填、绝不代点确认），并与 chrome-devtools / playwright 彻底隔离不混用。
---

# WebAssistant 操作边界与路由规范（MCP / CLI 通用）

当你操作已接入 **WebAssistant** 的业务系统时，必须严格遵守以下规范：

## 1. 工具边界铁律：绝不混用

- **已接入 WebAssistant 的业务系统**（用户在目标页面 Dock 点击「一键连接本地 Agent」）：
  - **全程只使用 `webassistant` MCP 或 `wa` CLI** 完成导航、查询、表单预填与浮层操控。
  - **严禁调用** `chrome-devtools__*` / `playwright__*` / `puppeteer` 等通用浏览器工具（包括 `take_snapshot`、`click`、`fill`、`evaluate_script`、`new_page` 等），即使觉得缺少某个页面信息也不得跨工具截屏或点击 DOM。
- **未接入 WebAssistant 的普通外部网页**：
  - 才使用 `chrome-devtools` / `playwright` 等通用浏览器工具。

## 2. 标准执行流程（先监听 → 页面点连接 → 读规则 → 执行 → 等人工确认）

| 步骤 | MCP 方式（`@webassistant/mcp-server`） | CLI 方式（`npm i -g @webassistant/mcp-server`） |
|---|---|---|
| 0. 进入监听 | `webassistant__start_listening({})` | `wa listen` |
| 1. 检查连接与心跳 | `webassistant__get_connection_status({})` | `wa status` |
| 2. 读规则与状态 | `webassistant__get_site_rules({})` | `wa rules` |
| 3. 跳转合法业务页 | `webassistant__navigate_page({ tag })` | `wa nav <tag> [paramsJson]` |
| 4. 调用语义业务方法 | `webassistant__call_page_method({ name, args })` | `wa call <methodName> '[...]'` 或 `wa call <methodName> '{...}'` |
| 5. 搜索 / 召回页面 | `search_pages` / `recall_page_context` | `wa search <query>` / `wa recall <tag>` |
| 6. 结束释放端口 | `webassistant__stop_listening({})` | `wa stop` |

### 关键纪律
1. **未连接页面时**：先开启监听（`start_listening` / `wa listen`），明确提示用户到目标业务页面右下角 Dock 点击 **「本地 Agent」→「连接本地 Agent」**，等待用户确认连接后再继续；**不要**擅自用 `chrome-devtools` 新开浏览器。
2. **先读规则与策略再动手**：连上后第一步调用 `get_site_rules` / `wa rules`，一次性拿到 `globalRules`、`pageRules`、`policies`（方法执行策略图例）、`recentObservations`（含 `active-mcp-tree.shell.layoutMode`）、`shellMethods`、`currentPageMethods` 和 `pages` 目录。
3. **按方法执行策略行动**：
   - 标为 `read` 或 `auto` 的方法可直接执行或按需批量调用，完成后汇总结果；
   - 标为 `confirm`、或调用结果返回 `requiresUserConfirmation: true` / `policyHint` 的方法，只负责打开确认界面并预填参数——调用完成后**立即停止**，清晰汇报已预填内容并提示用户在页面上人工点击确认；
   - 若站点在 `policies` 中声明了自定义策略（如 `batch-auto`、`finance-confirm`），严格按该策略的 `prompt` 说明执行；
   - **绝不**宣称已提交/已发布，也**绝不**借用其他工具的 `click` 代点保存按钮。
4. **任务彻底结束**：用户确认不再需要操作网页时，调用 `stop_listening` / `wa stop` 释放本地 `19527` 端口。
