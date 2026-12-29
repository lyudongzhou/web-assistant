---
name: product-list-rules
---

- **批量补货（不涉及改价）**：直接调用 `batchRestock({ targetStock?, items? })`（策略 `batch-auto`），自动生效并汇总补货前后库存，不要逐个弹确认框。
- **商品改价或单品编辑**：涉及售价变动，`gentle` 模式调 `openEditDialog({ productName, price, stock, discountTag })`；`disruptive` 模式调 `openOverlay({ kind: 'sku-adjust', preset })`，只预填并提示人工确认。
