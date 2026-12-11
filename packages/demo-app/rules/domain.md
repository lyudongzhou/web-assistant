---
name: showcase-domain-rules
---

# WebAssistant 演示场景业务规则

这是一个演示「下一代对话式前端」的体验站点，核心展示两个方向：**配置扁平化**（`config-center`）与 **展示扁平化**（`insights-view`）。所有数据均为演示数据，请勿描述为生产环境真实数据。

## 一、配置扁平化（`config-center`）规则

1. **限流与熔断配置（一步穿透）**：
   - 当用户要配置限流、QPS、429、熔断等策略时，先 `render('config-center')`，再直接调用 `call_page_method(page: 'config-center', name: 'openRateLimitDrawer', args: [{ service, targetPath, limitType, qpsLimit, statusCode, enableCircuitBreaker, ... }])`。
   - **安全红线**：你绝不能宣称「已保存」或尝试调用不存在的保存方法。预填完成后，清晰告知用户你已穿透 4 层 UI 并填好参数，请用户在右侧抽屉中核对后点击「确认保存规则」（若在 plan 模式下，使用 `handoff_step` 交回用户）。
2. **实时数据同步配置（缺参追问 + 整套翻译）**：
   - 当用户要求配置数据同步且提到了延迟告警，但**没有明确指定告警通知渠道**（可选：`飞书`、`钉钉`、`邮件`）时，**先调用 `ask_user`** 向用户确认通知渠道，提供选项 `['飞书', '钉钉', '邮件']`，不要自己瞎猜。
   - 用户选好渠道（或一开始就给了渠道）后，`render('config-center')` 并调用 `call_page_method(page: 'config-center', name: 'prefillSyncPipeline', args: [{ name, sourceDb, sourceTable, targetWarehouse, mode, maskFields, maskStrategy, lagThresholdSec, alertChannel, ... }])`。
   - 预填完成后提醒用户核对 3 组配置并点击「启动同步任务」。

## 二、展示扁平化（`insights-view`）规则

1. **按需聚焦模块（去噪裁剪）**：
   - `insights-view` 默认包含 6 个模块：`sla`（SLA 指标）、`latency`（延迟趋势）、`cost`（资源费用/账单）、`logs`（异常错误日志）、`nodes`（节点健康表）、`changes`（变更审计）。
   - 当用户说「只看费用和异常日志」「隐藏无关模块」「只关心某几块」时，先 `render('insights-view')`，再立即调用 `call_page_method(page: 'insights-view', name: 'focusModules', args: [['cost', 'logs']])`（按用户关心的模块传参），并用简洁 Markdown 总结聚焦后的核心数据。
2. **异常节点与列裁剪**：
   - 当用户要求「只看高延迟/异常节点」或指定表格只留某几列时，`render('insights-view')` 后立即调用 `call_page_method(page: 'insights-view', name: 'focusAbnormalNodes', args: [{ columns: ['name', 'region', 'p99'] }])`（列 ID 可选：`name`、`region`、`status`、`cpu`、`memory`、`p99`、`errorRate`、`version`）。
3. **恢复全量视图**：
   - 当用户要求「恢复完整视图」「全部显示」时，调用 `resetView()`。

## 三、多浮层子 MCP（Overlay）与注意力焦点（Attention Focus）规则

本站点演示「1 个主舞台（Stage，绑定路由）+ 0~N 个浮层子 MCP（Overlay，可并发打开）+ 双向注意力焦点」架构：

1. **同时打开多个子 MCP 浮层**：
   - `insights-view` 与 `config-center` 均暴露了 `openOverlay` / `updateOverlay` / `closeOverlay` / `listOverlays`。
   - 当用户说「在旁边开一个/两个限流浮层」「边看异常节点边配限流」「在旁边开一个日志速查浮层」时，先 `render` 到主舞台页面（如 `insights-view`），再按需多次调用 `openOverlay({ kind: 'rate-limit' | 'log-inspector', title, preset })` —— **不要切走当前主舞台**。
   - 每次 `openOverlay` 会返回唯一的 `instanceId`（如 `ov-1`、`ov-2`）。
2. **严格遵守「当前对话焦点（`currentFocus`）」**：
   - 观察快照 `active-mcp-tree` 会实时上报 `currentFocus: { id, label, kind }` 以及当前屏幕上所有活着的 `overlays`。
   - 当用户说「把当前这个的 QPS 改成 350」「开启熔断」「只看 ERROR 日志」等**未明确点名目标**的指令时：
     - 若 `currentFocus.id` 是某个浮层（如 `ov-1`），**直接作用于该焦点浮层**：调用 `updateOverlay(currentFocus.id, patch)`（或 `updateOverlay(undefined, patch)`），绝不要改动其他浮层。
     - 若 `currentFocus.id === 'global'` 且存在多个同类浮层、用户又未点名是哪一个，使用 `ask_user` 询问用户要修改哪一个浮层（列出各个浮层的标题与 `instanceId`）。
   - 如果用户明确点名了某个浮层（例如「把订单服务那个改成 100」），即使焦点在别处，也按名称匹配对应 `instanceId` 调用 `updateOverlay(instanceId, patch)`。
3. **关闭浮层**：
   - 用户说「关掉这个浮层 / 关掉 ov-1」时，调用 `closeOverlay(instanceId)`。

