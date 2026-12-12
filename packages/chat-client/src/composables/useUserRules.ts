// 无头 composable：管理浏览器端用户自定义的轻量规则/Skill（持久化在 localStorage，支持上传 .md/.txt 与一键清除）。
import { computed, ref } from 'vue'
import type { ChatUserRule } from '@webassistant/protocol/websocket'
import {
  clearUserRules,
  DEFAULT_USER_RULES_STORAGE_KEY,
  loadUserRules,
  saveUserRules,
  toActiveChatUserRules,
  type StoredUserRule,
} from '../lib/userRulesStorage.js'

function nextRuleId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function useUserRules(storageKey = DEFAULT_USER_RULES_STORAGE_KEY) {
  const rules = ref<StoredUserRule[]>(loadUserRules(storageKey))

  const activeRules = computed<ChatUserRule[]>(() => toActiveChatUserRules(rules.value))

  function persist(): void {
    saveUserRules(rules.value, storageKey)
  }

  function addRule(name: string, content: string): StoredUserRule | null {
    const trimmedContent = content.trim()
    if (!trimmedContent) return null
    const rule: StoredUserRule = {
      id: nextRuleId(),
      name: name.trim() || '自定义规则',
      content: trimmedContent,
      enabled: true,
      updatedAt: Date.now(),
    }
    rules.value = [rule, ...rules.value]
    persist()
    return rule
  }

  function toggleRule(id: string): void {
    rules.value = rules.value.map((rule) =>
      rule.id === id ? { ...rule, enabled: !rule.enabled, updatedAt: Date.now() } : rule,
    )
    persist()
  }

  function removeRule(id: string): void {
    rules.value = rules.value.filter((rule) => rule.id !== id)
    persist()
  }

  function clearAll(): void {
    rules.value = []
    clearUserRules(storageKey)
  }

  async function importRuleFile(file: File): Promise<StoredUserRule | null> {
    const content = await file.text()
    const baseName = file.name.replace(/\.(md|txt)$/i, '') || file.name
    return addRule(baseName, content)
  }

  return {
    rules,
    activeRules,
    addRule,
    toggleRule,
    removeRule,
    clearAll,
    importRuleFile,
  }
}
