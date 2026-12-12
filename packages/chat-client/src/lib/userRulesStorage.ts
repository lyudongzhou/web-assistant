// 浏览器本地个人规则 / Skill 持久化（localStorage，按站点隔离，支持单条开关与一键清除）。
import type { ChatUserRule } from '@webassistant/protocol/websocket'

export const DEFAULT_USER_RULES_STORAGE_KEY = 'wa:user-rules:v1'

export interface StoredUserRule extends ChatUserRule {
  enabled: boolean
  updatedAt: number
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

export function loadUserRules(storageKey = DEFAULT_USER_RULES_STORAGE_KEY): StoredUserRule[] {
  const storage = getStorage()
  if (!storage) return []
  try {
    const raw = storage.getItem(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is StoredUserRule =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.content === 'string',
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        content: item.content,
        enabled: item.enabled !== false,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      }))
  } catch {
    return []
  }
}

export function saveUserRules(
  rules: readonly StoredUserRule[],
  storageKey = DEFAULT_USER_RULES_STORAGE_KEY,
): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.setItem(storageKey, JSON.stringify(rules))
  } catch {
    // 隐私模式或空间已满时静默降级为内存态
  }
}

export function clearUserRules(storageKey = DEFAULT_USER_RULES_STORAGE_KEY): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(storageKey)
  } catch {
    // ignore
  }
}

/** 提取已启用且非空的规则，转为协议层的 ChatUserRule[] */
export function toActiveChatUserRules(rules: readonly StoredUserRule[]): ChatUserRule[] {
  return rules
    .filter((rule) => rule.enabled && rule.content.trim().length > 0)
    .map(({ id, name, content }) => ({ id, name, content }))
}
