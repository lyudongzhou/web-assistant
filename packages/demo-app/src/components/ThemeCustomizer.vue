<template>
  <!-- 顶栏触发入口：点击直接弹出插件化注册的 theme-customizer 子 MCP 浮层（可拖拽 / 最小化 / AI 双向焦点操控） -->
  <button
    type="button"
    class="trigger-btn"
    :class="{ active: isOpen }"
    title="打开外观定制子 MCP 浮层（可拖拽，也支持直接让 AI 操控换肤）"
    @click="toggleThemeOverlay"
  >
    <span class="swatch-dot" :style="{ background: currentPreset.accent }"></span>
    <span>外观定制</span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { closeOverlay, openOverlay, overlays } from '../mcp/overlayStore'
import { THEME_PRESETS, themeState } from '../stores/themeStore'

const currentPreset = computed(
  () => THEME_PRESETS.find((p) => p.id === themeState.preset) ?? THEME_PRESETS[0],
)

const activeThemeOverlay = computed(() =>
  overlays.find((ov) => ov.kind === 'theme-customizer' && ov.windowState !== 'minimized'),
)

const isOpen = computed(() => Boolean(activeThemeOverlay.value))

function toggleThemeOverlay(): void {
  if (activeThemeOverlay.value) {
    closeOverlay(activeThemeOverlay.value.instanceId)
  } else {
    openOverlay({ kind: 'theme-customizer' })
  }
}
</script>

<style scoped>
.trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: rgba(255, 255, 255, 0.85);
  color: var(--app-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}
.trigger-btn:hover,
.trigger-btn.active {
  border-color: var(--app-primary);
  background: #ffffff;
  box-shadow: 0 4px 12px -4px rgba(37, 99, 235, 0.24);
}
.swatch-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.08);
}
</style>
