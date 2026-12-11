---
name: store-orders-rules
---

物流卡滞超 48h 赔付标准：黑金 VIP ¥100 券、黄金会员 ¥50、普通会员 ¥20。
`gentle` 模式调 `openRefundDialog(...)`；`disruptive` 模式调 `openOverlay({ kind: 'refund-care', preset })`，预填后提醒人工确认发出。
