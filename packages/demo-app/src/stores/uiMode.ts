// 演示站升级模式状态：
//  - 'gentle'     温和升级模式：经典「左 Menu + 上 Title + 中 Main」，仅加一个右下角 AI 对话框
//  - 'disruptive' 颠覆升级模式：无左侧 Menu，极简意图首页 + 多浮层子 MCP + 双向注意力焦点
import { ref } from 'vue'

export type UpgradeMode = 'gentle' | 'disruptive'

const STORAGE_KEY = 'wa_demo_upgrade_mode_v1'

function loadInitialMode(): UpgradeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'gentle' || saved === 'disruptive') return saved
  } catch {
    // 忽略存储异常
  }
  return 'disruptive'
}

export const upgradeMode = ref<UpgradeMode>(loadInitialMode())
/** 颠覆升级模式下右侧固定 AI 对话侧栏是否当前展开（供 AppShell 预留右侧分屏空间） */
export const assistantSidebarPinned = ref(false)

export function setUpgradeMode(mode: UpgradeMode): void {
  upgradeMode.value = mode
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // 忽略存储异常
  }
}
