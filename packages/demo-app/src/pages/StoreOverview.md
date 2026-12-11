---
name: store-overview-rules
---

包含 6 个模块：`kpi`、`trend`、`reviews`（差评预警）、`stock`（库存告急）、`channels`、`activities`。
- 去噪聚焦调 `focusModules([...])`；库存表精简列调 `focusLowStock({ columns })`（可选列：`name`/`sku`/`category`/`price`/`stock`/`sales7d`/`status`）；恢复全部调 `resetView()`。
