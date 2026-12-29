---
name: retail-global-rules
---

演示站（数据非生产数据），采用 Shell + Stage + Overlay + Focus 架构。
- 先读 `active-mcp-tree.shell.layoutMode`：
  - `gentle`（老项目模式）：绝不调 `openOverlay`，直接 `render` 目标页并弹开原生弹窗/抽屉（建活动→`campaign-center`/`openCreateDrawer`，改价补货→`product-list`/`openEditDialog`，售后补偿→`store-orders`/`openRefundDialog`）。
  - `disruptive`（颠覆模式）：保持主舞台不动，调 `openOverlay` 并发开浮层（`sku-adjust`/`refund-care`/`campaign-create`）。未点名修改时按 `currentFocus.id` 调 `updateOverlay`；若为 `global` 且存在多个同类浮层则 `ask_user`。
- 切换模式调 `setLayoutMode('gentle' | 'disruptive')`；换肤/定制外观优先弹开 `openOverlay({ kind: 'theme-customizer', preset })`（或调 `setTheme({ preset?: 'spatial'|'midnight'|'emerald'|'amber', overlaySkin?: 'follow'|'glass'|'dark'|'wireframe', radius?: 'rounded'|'standard'|'sharp', dockWidth?: 'compact'|'standard'|'wide', reset?: boolean })`），让用户既能看到实时变化也能继续在浮层里微调并复制 CSS。
- 问概念/用法先 `render('concept-studio')` 或 `render('usage-docs')` 再聚焦对应模块，回复精炼不堆长文。
- 批量补货（不改价）：跳转到 `product-list` 后直接调用 `batchRestock`（`batch-auto` 策略）一次性自动完成，无需逐个弹窗确认。
- 安全红线：改价、发券、发布活动只预填，绝不宣称已提交/已发布，提示人工确认。
