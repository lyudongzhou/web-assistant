<template>
  <!-- 插件化注册的「外观与扩展实验室」子 MCP 浮层内容（通过 registerOverlayRenderer('theme-customizer', ...) 挂载到 OverlayHost） -->
  <div class="theme-ov-body" :class="{ 'is-dark': isOverlayDark }">
    <div class="group">
      <span class="group-label">1. 预设主题（Dock + 浮层联动）</span>
      <div class="preset-grid">
        <button
          v-for="p in THEME_PRESETS"
          :key="p.id"
          type="button"
          class="preset-card"
          :class="{ active: themeState.preset === p.id }"
          @click="applyPatch({ preset: p.id })"
        >
          <span class="preset-swatch" :style="{ background: p.swatch }">
            <span class="preset-accent" :style="{ background: p.accent }"></span>
          </span>
          <span class="preset-meta">
            <strong>{{ p.label }}</strong>
            <small>{{ p.desc }}</small>
          </span>
        </button>
      </div>
    </div>

    <div class="group">
      <span class="group-label">2. 浮层独立皮肤（Overlay `--ov-*`）</span>
      <div class="seg-row">
        <button
          v-for="item in OVERLAY_SKINS"
          :key="item.id"
          type="button"
          class="seg-btn"
          :class="{ active: themeState.overlaySkin === item.id }"
          @click="applyPatch({ overlaySkin: item.id })"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div class="two-col">
      <div class="group">
        <span class="group-label">3. 圆角气质</span>
        <div class="seg-row">
          <button
            v-for="r in RADIUS_OPTIONS"
            :key="r.id"
            type="button"
            class="seg-btn"
            :class="{ active: themeState.radius === r.id }"
            @click="applyPatch({ radius: r.id })"
          >
            {{ r.label }}
          </button>
        </div>
      </div>

      <div class="group">
        <span class="group-label">4. Dock 宽度</span>
        <div class="seg-row">
          <button
            v-for="w in WIDTH_OPTIONS"
            :key="w.id"
            type="button"
            class="seg-btn"
            :class="{ active: themeState.dockWidth === w.id }"
            @click="applyPatch({ dockWidth: w.id })"
          >
            {{ w.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="code-box">
      <div class="code-head">
        <span>实时 CSS Token（可直接复制到项目）</span>
        <button type="button" class="copy-btn" @click="copyCss">
          {{ copied ? '✓ 已复制' : '复制 CSS' }}
        </button>
      </div>
      <pre class="code-pre"><code>{{ generatedCssSnippet }}</code></pre>
    </div>

    <footer class="ov-theme-foot">
      <button type="button" class="reset-btn" @click="onReset">恢复默认</button>
      <RouterLink
        class="doc-link"
        :to="{ name: 'UsageDocs', query: { section: 'customize' } }"
      >
        查看插槽与无头扩展文档 →
      </RouterLink>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { OverlayInstance } from '../mcp/overlayStore'
import {
  generatedCssSnippet,
  isOverlayDark,
  resetThemeState,
  setTheme,
  THEME_PRESETS,
  themeState,
  type DockWidthScale,
  type OverlaySkinId,
  type RadiusScale,
  type ThemeState,
} from '../stores/themeStore'

const props = defineProps<{
  overlay: OverlayInstance
}>()

const emit = defineEmits<{
  (e: 'change'): void
  (e: 'close'): void
}>()

const OVERLAY_SKINS: { id: OverlaySkinId; label: string }[] = [
  { id: 'follow', label: '跟随主题' },
  { id: 'glass', label: '毛玻璃' },
  { id: 'dark', label: '暗夜' },
  { id: 'wireframe', label: '极简线框' },
]

const RADIUS_OPTIONS: { id: RadiusScale; label: string }[] = [
  { id: 'rounded', label: '圆润' },
  { id: 'standard', label: '标准' },
  { id: 'sharp', label: '锐利' },
]

const WIDTH_OPTIONS: { id: DockWidthScale; label: string }[] = [
  { id: 'compact', label: '紧凑' },
  { id: 'standard', label: '标准' },
  { id: 'wide', label: '宽屏' },
]

function syncToOverlay(next: ThemeState): void {
  Object.assign(props.overlay.state, next)
  emit('change')
}

function applyPatch(patch: Partial<ThemeState>): void {
  const next = setTheme(patch)
  syncToOverlay(next)
}

function onReset(): void {
  const next = resetThemeState()
  syncToOverlay(next)
}

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

async function copyCss(): Promise<void> {
  try {
    await navigator.clipboard.writeText(generatedCssSnippet.value)
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    // ignore
  }
}
</script>

<style scoped>
.theme-ov-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.group-label {
  font-size: 11px;
  font-weight: 650;
  color: var(--ov-text-secondary, var(--app-text-secondary));
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.preset-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 10px;
  border: 1px solid var(--ov-border, var(--app-border));
  background: rgba(148, 163, 184, 0.08);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease;
}
.preset-card:hover {
  transform: translateY(-1px);
  border-color: var(--ov-focus-border, var(--app-primary));
}
.preset-card.active {
  border-color: var(--ov-focus-border, var(--app-primary));
  background: rgba(37, 99, 235, 0.12);
}
.preset-swatch {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  flex: 0 0 auto;
}
.preset-accent {
  position: absolute;
  right: 2px;
  bottom: 2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.9);
}
.preset-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.preset-meta strong {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--ov-text, var(--app-text));
}
.preset-meta small {
  font-size: 10px;
  color: var(--ov-text-secondary, var(--app-text-muted));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.seg-row {
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: rgba(148, 163, 184, 0.14);
}
.seg-btn {
  flex: 1;
  padding: 4px 5px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ov-text-secondary, var(--app-text-secondary));
  font: inherit;
  font-size: 10.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease;
}
.seg-btn.active {
  background: var(--ov-focus-border, var(--app-primary));
  color: #ffffff;
  font-weight: 650;
}
.code-box {
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: #0f172a;
  color: #e2e8f0;
  overflow: hidden;
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 9px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 10.5px;
  color: #94a3b8;
}
.copy-btn {
  border: 0;
  border-radius: 5px;
  padding: 2px 7px;
  background: rgba(56, 189, 248, 0.2);
  color: #7dd3fc;
  font: inherit;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}
.copy-btn:hover {
  background: rgba(56, 189, 248, 0.32);
}
.code-pre {
  margin: 0;
  padding: 7px 9px;
  max-height: 92px;
  overflow: auto;
  font-family: var(--app-font-mono);
  font-size: 10px;
  line-height: 1.48;
}
.ov-theme-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 6px;
  border-top: 1px solid var(--ov-border, var(--app-border));
}
.reset-btn {
  border: 0;
  background: transparent;
  color: var(--ov-text-secondary, var(--app-text-muted));
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 6px;
}
.reset-btn:hover {
  background: rgba(148, 163, 184, 0.16);
  color: var(--ov-text, var(--app-text));
}
.doc-link {
  font-size: 11px;
  font-weight: 600;
  color: var(--ov-focus-border, var(--app-primary));
}
.doc-link:hover {
  text-decoration: underline;
}
</style>
