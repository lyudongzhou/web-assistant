---
name: product-list-rules
---

商品改价补货：`gentle` 模式调 `openEditDialog({ productName, price, stock, discountTag })`；`disruptive` 模式调 `openOverlay({ kind: 'sku-adjust', preset })`。
