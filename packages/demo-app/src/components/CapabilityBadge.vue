<script setup lang="ts">
// 页面级「能力徽标」：简洁呈现本页已接入的 WebAssistant 能力面。
defineProps<{
  /** 本页演示的能力（短标签，2-4 个字） */
  items: string[]
  /** 可选补充说明（一句话） */
  hint?: string
}>()
</script>

<template>
  <div class="capability">
    <span class="label">AI 接入面</span>
    <div class="chips">
      <span v-for="item in items" :key="item" class="chip">{{ item }}</span>
    </div>
    <span v-if="hint" class="hint">{{ hint }}</span>
  </div>
</template>

<style scoped>
.capability {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  margin: 0 0 var(--app-space-5);
  padding: 10px 14px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius);
  background: var(--app-surface-glass);
  backdrop-filter: blur(12px);
  box-shadow: var(--app-shadow-xs);
  font-size: 12px;
  color: var(--app-text-secondary);
}
.label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-text);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-family: var(--app-font-mono);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}
.hint {
  color: var(--app-text-muted);
  margin-left: auto;
}
@media (max-width: 900px) {
  .hint {
    margin-left: 0;
  }
}
</style>
