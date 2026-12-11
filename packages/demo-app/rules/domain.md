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
