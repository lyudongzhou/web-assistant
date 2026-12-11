<template>
  <div class="customizer-wrap">
    <button
      type="button"
      class="trigger-btn"
      :class="{ active: themeCustomizerOpen }"
      title="实时定制 Dock 与浮层样式（CSS Design Tokens）"
      @click="themeCustomizerOpen = !themeCustomizerOpen"
    >
      <span class="swatch-dot" :style="{ background: currentPreset.accent }"></span>
      <span>外观定制</span>
    </button>

    <Transition name="pop">
      <section v-if="themeCustomizerOpen" class="popover" aria-label="Dock 与浮层外观定制面板">
        <header class="pop-head">
          <div>
            <strong>外观与扩展实验室</strong>
            <p>改 CSS Token 即可零侵入换肤，实时同步 Dock 与浮层</p>
          </div>
          <button type="button" class="close-btn" aria-label="关闭" @click="themeCustomizerOpen = false">
            ×
          </button>
        </header>

        <div class="group">
          <span class="group-label">1. 一键预设主题（Dock + 浮层联动）</span>
          <div class="preset-grid">
            <button
              v-for="p in THEME_PRESETS"
              :key="p.id"
              type="button"
              class="preset-card"
              :class="{ active: themeState.preset === p.id }"
              @click="themeState.preset = p.id"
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
              @click="themeState.overlaySkin = item.id"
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
                @click="themeState.radius = r.id"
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
                @click="themeState.dockWidth = w.id"
              >
                {{ w.label }}
              </button>
            </div>
          </div>
        </div>

        <div class="code-box">
          <div class="code-head">
            <span>实时生成的 CSS Token（复制到你的项目即生效）</span>
            <button type="button" class="copy-btn" @click="copyCss">
              {{ copied ? '✓ 已复制' : '复制 CSS' }}
            </button>
          </div>
          <pre class="code-pre"><code>{{ generatedCssSnippet }}</code></pre>
        </div>

        <footer class="pop-foot">
          <button type="button" class="reset-btn" @click="resetThemeState">恢复默认</button>
          <RouterLink
            class="doc-link"
            :to="{ name: 'UsageDocs', query: { section: 'customize' } }"
            @click="themeCustomizerOpen = false"
          >
            查看插槽与 Headless 重写文档 →
          </RouterLink>
        </footer>
      </section>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  generatedCssSnippet,
  resetThemeState,
  THEME_PRESETS,
  themeCustomizerOpen,
  themeState,
  type DockWidthScale,
  type OverlaySkinId,
  type RadiusScale,
} from '../stores/themeStore'

const OVERLAY_SKINS: { id: OverlaySkinId; label: string }[] = [
  { id: 'follow', label: '跟随主题' },
  { id: 'glass', label: '毛玻璃' },
  { id: 'dark', label: '暗夜指挥台' },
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

const currentPreset = computed(
  () => THEME_PRESETS.find((p) => p.id === themeState.preset) ?? THEME_PRESETS[0],
)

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
    // fallback
  }
}
</script>

<style scoped>
.customizer-wrap {
  position: relative;
}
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
.popover {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: min(420px, calc(100vw - 24px));
  padding: 16px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 24px 60px -16px rgba(15, 23, 42, 0.25), 0 4px 16px -4px rgba(15, 23, 42, 0.08);
  z-index: 120;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pop-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.pop-head strong {
  display: block;
  font-size: 14px;
  font-weight: 700;
  color: var(--app-text);
}
.pop-head p {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--app-text-muted);
}
.close-btn {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--app-text-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
.close-btn:hover {
  background: rgba(15, 23, 42, 0.06);
  color: var(--app-text);
}
.group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.group-label {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--app-text-secondary);
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.preset-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--app-border);
  background: var(--app-surface-subtle);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease;
}
.preset-card:hover {
  border-color: var(--app-border-strong);
  transform: translateY(-1px);
}
.preset-card.active {
  border-color: var(--app-primary);
  background: rgba(37, 99, 235, 0.06);
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
}
.preset-swatch {
  position: relative;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  flex: 0 0 auto;
}
.preset-accent {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.9);
}
.preset-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.preset-meta strong {
  font-size: 12px;
  font-weight: 650;
  color: var(--app-text);
}
.preset-meta small {
  font-size: 10.5px;
  color: var(--app-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.seg-row {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.05);
}
.seg-btn {
  flex: 1;
  padding: 5px 6px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 11px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease;
}
.seg-btn.active {
  background: #ffffff;
  color: var(--app-text);
  font-weight: 650;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
}
.code-box {
  border-radius: 11px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  background: #0f172a;
  color: #e2e8f0;
  overflow: hidden;
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 11px;
  color: #94a3b8;
}
.copy-btn {
  border: 0;
  border-radius: 6px;
  padding: 3px 8px;
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.copy-btn:hover {
  background: rgba(56, 189, 248, 0.28);
}
.code-pre {
  margin: 0;
  padding: 8px 10px;
  max-height: 110px;
  overflow: auto;
  font-family: var(--app-font-mono);
  font-size: 10.5px;
  line-height: 1.5;
}
.pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 4px;
  border-top: 1px solid var(--app-border);
}
.reset-btn {
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 6px;
}
.reset-btn:hover {
  background: rgba(15, 23, 42, 0.05);
  color: var(--app-text);
}
.doc-link {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--app-primary);
}
.doc-link:hover {
  text-decoration: underline;
}
.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s var(--app-ease);
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
</style>
