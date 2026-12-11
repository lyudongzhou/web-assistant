---
name: campaign-center-rules
---

新建满减/大促活动若未说明通知渠道，先 `ask_user(['短信', '站内信', '微信服务通知'])`，不要猜测。
拿到渠道后：`gentle` 模式调 `openCreateDrawer(...)`；`disruptive` 模式用 `openOverlay({ kind: 'campaign-create', preset })`。
