// 轻量触发桥：让极简首页的意图气泡 / 输入框可以直接展开并驱动右下角 <HostAssistantDock>。
type TriggerHandlers = {
  sendPrompt: (text: string) => void
  openPanel: () => void
}

let activeHandlers: TriggerHandlers | null = null

export function registerAssistantTrigger(handlers: TriggerHandlers | null): void {
  activeHandlers = handlers
}

export function triggerAssistantPrompt(text: string): void {
  activeHandlers?.sendPrompt(text)
}

export function openAssistantPanel(): void {
  activeHandlers?.openPanel()
}
