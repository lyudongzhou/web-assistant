<template>
  <!-- @description 首页极简意图空间：无传统导航菜单，中央输入框直连 AI 助手，周围悬浮飘动概念/用法/实战三大主题泡泡与直达快捷泡泡（内置人性化滚动字幕，点击零等待直达） -->
  <section class="intent-space">
    <!-- 背景柔和光晕 -->
    <div class="ambient-glow g1" aria-hidden="true"></div>
    <div class="ambient-glow g2" aria-hidden="true"></div>

    <!-- 中央核心区：极简标语 + 意图输入框 -->
    <div class="center-stage">
      <div class="brand-pill">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>WebAssistant · 前端 Web-MCP 工作台</span>
      </div>

      <h1 class="headline">把你的 Web 页面，变成带 UI 的 MCP</h1>
      <p class="subtitle">
        没有传统菜单栏。你可以直接在下方输入想问的问题或想做的事，也可以点击漂浮的泡泡<strong>零等待直达</strong>。
      </p>

      <form class="composer" @submit.prevent="submitPrompt">
        <input
          v-model="draft"
          class="composer-input"
          type="text"
          :placeholder="activePlaceholder"
          aria-label="告诉 WebAssistant 你想了解什么或做什么"
        />
        <button class="composer-btn" type="submit" :disabled="!draft.trim()">
          <span>发给 AI</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </div>

    <!-- 三大悬浮主题泡泡（带人性化滚动字幕，点击零等待直达） -->
    <div class="orb-stage" aria-label="三大核心入口泡泡">
      <button
        v-for="(orb, idx) in PRIMARY_ORBS"
        :key="orb.id"
        type="button"
        class="orb-card"
        :class="[orb.theme, `float-${idx + 1}`]"
        @click="goRoute(orb.to)"
      >
        <div class="orb-top">
          <span class="orb-step">{{ orb.step }}</span>
          <span class="orb-chip">{{ orb.chip }}</span>
        </div>

        <h2 class="orb-title">{{ orb.title }}</h2>
        <p class="orb-desc">{{ orb.desc }}</p>

        <!-- 人性化滚动字幕 -->
        <div class="ticker" aria-live="off">
          <Transition name="ticker-slide" mode="out-in">
            <span :key="`${orb.id}-${tickerIndex % orb.lines.length}`" class="ticker-line">
              {{ orb.lines[tickerIndex % orb.lines.length] }}
            </span>
          </Transition>
        </div>

        <span class="orb-enter">{{ orb.cta }} →</span>
      </button>
    </div>

    <!-- 底部轻盈悬浮快捷小泡泡（直达高频子章节，零等待） -->
    <div class="mini-orbs" aria-label="高频直达快捷泡泡">
      <button
        v-for="(mini, idx) in QUICK_ORBS"
        :key="mini.label"
        type="button"
        class="mini-orb"
        :style="{ animationDelay: `${idx * 0.45}s` }"
        @click="goRoute(mini.to)"
      >
        <span class="mini-dot" :class="mini.tone" aria-hidden="true"></span>
        <span>{{ mini.label }}</span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { triggerAssistantPrompt } from '../utils/assistantTrigger'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import type { UpgradeMode } from '../stores/uiMode'

interface PrimaryOrb {
  id: string
  step: string
  chip: string
  theme: 'concept' | 'usage' | 'playground'
  title: string
  desc: string
  lines: string[]
  cta: string
  to: RouteLocationRaw
}

const router = useRouter()
const draft = ref('')
const tickerIndex = ref(0)

const PLACEHOLDERS = [
  '你可以问我：什么是 Web-MCP，和传统后端 MCP 有什么区别？',
  '你可以问我：老项目怎么零重构接入，要装哪些包？',
  '你可以问我：Agent Server 怎么部署和做公网防刷？',
  '你可以让我：打开经营总览只看差评预警和库存告急',
  '你可以让我：原地建一个满 300 减 50 的耳机大促活动',
]

const activePlaceholder = computed(() => PLACEHOLDERS[tickerIndex.value % PLACEHOLDERS.length])

const PRIMARY_ORBS: PrimaryOrb[] = [
  {
    id: 'concept',
    step: '01 · 概念泡泡',
    chip: '1 分钟看懂',
    theme: 'concept',
    title: '什么是 Web-MCP？',
    desc: '前端组件即工具：四层运行时架构、双升级路径与人机安全边界。',
    lines: [
      '💬 你可以问我：Web-MCP 和传统 MCP 有啥区别？',
      '💬 你可以问我：Shell + Stage + Overlay 怎么协作？',
      '💬 你可以问我：多浮层并发时注意力焦点怎么工作？',
    ],
    cta: '进入概念全景',
    to: { name: 'ConceptStudio' },
  },
  {
    id: 'usage',
    step: '02 · 用法泡泡',
    chip: '完整工程手册',
    theme: 'usage',
    title: '怎么接入与部署？',
    desc: '包安装、老项目 4 步改造、新项目规范、Manifest v2、分析器与部署防刷。',
    lines: [
      '💬 你可以问我：老项目怎么不拆弹窗 4 步零侵入接入？',
      '💬 你可以问我：wc-analyze 怎么自动生成 manifest？',
      '💬 你可以问我：Agent Server 怎么配 Nginx 和防刷限流？',
    ],
    cta: '打开用法指南',
    to: { name: 'UsageDocs' },
  },
  {
    id: 'playground',
    step: '03 · 实战泡泡',
    chip: '真实可交互',
    theme: 'playground',
    title: '在线实战工作台',
    desc: '进入「星河数码店铺后台」，亲手对比温和升级（原生弹窗）与颠覆升级（多浮层）。',
    lines: [
      '✨ 你可以让我：只看差评预警和库存告急，藏起其他模块',
      '✨ 你可以让我：在旁边同时开两个改价补货浮层',
      '✨ 你可以让我：跨页弹开原生抽屉填满 12 项大促配置',
    ],
    cta: '进入实战演练',
    to: { name: 'PlaygroundHub' },
  },
]

const QUICK_ORBS: { label: string; tone: 'blue' | 'teal' | 'amber'; to: RouteLocationRaw }[] = [
  { label: '四层架构图', tone: 'blue', to: { name: 'ConceptStudio', query: { topic: 'layers' } } },
  { label: '安装哪些包', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'packages' } } },
  { label: '老项目改造 4 步', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'legacy' } } },
  { label: 'Manifest v2 结构', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'manifest' } } },
  { label: 'Agent 部署与防刷', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'deploy' } } },
  { label: '直接体验颠覆多浮层', tone: 'amber', to: { name: 'PlaygroundHub', query: { mode: 'disruptive' } } },
  { label: '直接体验温和原生弹窗', tone: 'amber', to: { name: 'PlaygroundHub', query: { mode: 'gentle' } } },
]

let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => {
    tickerIndex.value += 1
  }, 3400)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

function goRoute(to: RouteLocationRaw): void {
  void router.push(to)
}

function submitPrompt(): void {
  const value = draft.value.trim()
  if (!value) return
  triggerAssistantPrompt(value)
  draft.value = ''
}

defineExpose({
  /** 打开独立子 MCP 浮层（颠覆模式下原地弹出，不跳转页面） */
  openOverlay: (input: OpenOverlayInput) => openOverlay(input),
  /** 更新指定或当前焦点的子 MCP 浮层 */
  updateOverlay: (instanceId: string | undefined, patch: Record<string, unknown>) =>
    updateOverlay(instanceId, patch),
  /** 关闭指定或当前焦点的子 MCP 浮层 */
  closeOverlay: (instanceId?: string) => closeOverlay(instanceId),
  /** 列出当前所有已打开的子 MCP 浮层与焦点状态 */
  listOverlays: () => listOverlays(),
  /** 切换温和升级（gentle）或颠覆升级（disruptive）模式 */
  setLayoutMode: (mode: UpgradeMode) => switchLayoutMode(mode),
})
</script>

<style scoped>
.intent-space {
  position: relative;
  min-height: calc(100vh - 110px);
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 34px;
  padding: 18px 0 36px;
}
.ambient-glow {
  position: fixed;
  pointer-events: none;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.42;
  z-index: 0;
}
.ambient-glow.g1 {
  width: 420px;
  height: 420px;
  top: 8%;
  left: 10%;
  background: radial-gradient(circle, rgba(59, 130, 246, 0.24), transparent 70%);
}
.ambient-glow.g2 {
  width: 380px;
  height: 380px;
  bottom: 8%;
  right: 12%;
  background: radial-gradient(circle, rgba(16, 185, 129, 0.2), transparent 70%);
}
.center-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 720px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.brand-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 13px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-secondary);
  margin-bottom: 16px;
}
.pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--app-primary);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.16);
}
.headline {
  margin: 0;
  font-size: clamp(30px, 4.5vw, 44px);
  font-weight: 780;
  letter-spacing: -0.04em;
  line-height: 1.16;
  color: var(--app-text);
}
.subtitle {
  margin: 14px 0 0;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--app-text-secondary);
}
.subtitle strong {
  color: var(--app-text);
  font-weight: 600;
}
.composer {
  margin-top: 24px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 7px 7px 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(20px);
  border: 1px solid var(--app-border-strong);
  box-shadow: 0 18px 42px -16px rgba(15, 23, 42, 0.16), 0 1px 2px rgba(15, 23, 42, 0.05);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}
.composer:focus-within {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 4px var(--app-primary-ring), 0 20px 44px -16px rgba(37, 99, 235, 0.22);
}
.composer-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 14.5px;
  color: var(--app-text);
}
.composer-input::placeholder {
  color: var(--app-text-muted);
}
.composer-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 11px 20px;
  border: 0;
  border-radius: 999px;
  background: #0f172a;
  color: #fff;
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.16s var(--app-ease), background 0.16s ease, opacity 0.16s ease;
}
.composer-btn:hover:not(:disabled) {
  background: var(--app-primary);
  transform: translateY(-1px);
}
.composer-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 三大悬浮主题泡泡 */
.orb-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.orb-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 22px 22px 20px;
  border-radius: 24px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(22px) saturate(160%);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 14px 36px -18px rgba(15, 23, 42, 0.16), 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: transform 0.26s var(--app-ease), border-color 0.2s ease, box-shadow 0.26s ease;
}
.orb-card.concept {
  background: linear-gradient(155deg, rgba(239, 246, 255, 0.92), rgba(255, 255, 255, 0.9));
}
.orb-card.usage {
  background: linear-gradient(155deg, rgba(236, 253, 245, 0.9), rgba(255, 255, 255, 0.92));
}
.orb-card.playground {
  background: linear-gradient(155deg, rgba(255, 247, 237, 0.92), rgba(255, 255, 255, 0.92));
}
.float-1 {
  animation: orb-float 6.8s ease-in-out infinite;
}
.float-2 {
  animation: orb-float 7.6s ease-in-out infinite -2.1s;
}
.float-3 {
  animation: orb-float 6.4s ease-in-out infinite -4.2s;
}
.orb-card:hover {
  animation-play-state: paused;
  transform: translateY(-6px) scale(1.012);
  border-color: rgba(37, 99, 235, 0.36);
  box-shadow: 0 24px 48px -18px rgba(37, 99, 235, 0.22);
}
@keyframes orb-float {
  0%, 100% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(-7px);
  }
}
.orb-top {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.orb-step {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--app-primary);
}
.orb-card.usage .orb-step {
  color: #059669;
}
.orb-card.playground .orb-step {
  color: #d97706;
}
.orb-chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.055);
  color: var(--app-text-secondary);
  font-size: 11px;
  font-weight: 600;
}
.orb-title {
  margin: 2px 0 0;
  font-size: 18px;
  font-weight: 720;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.orb-desc {
  margin: 0;
  font-size: 12.8px;
  line-height: 1.62;
  color: var(--app-text-secondary);
}
.ticker {
  width: 100%;
  min-height: 44px;
  margin-top: 4px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(15, 23, 42, 0.07);
  display: flex;
  align-items: center;
  overflow: hidden;
}
.ticker-line {
  display: block;
  font-size: 12px;
  line-height: 1.48;
  color: #334155;
  font-weight: 500;
}
.ticker-slide-enter-active,
.ticker-slide-leave-active {
  transition: opacity 0.32s ease, transform 0.32s ease;
}
.ticker-slide-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.ticker-slide-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
.orb-enter {
  margin-top: auto;
  padding-top: 4px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--app-text);
  opacity: 0.78;
  transition: opacity 0.16s ease, transform 0.16s var(--app-ease), color 0.16s ease;
}
.orb-card:hover .orb-enter {
  opacity: 1;
  color: var(--app-primary);
  transform: translateX(3px);
}

/* 底部高频直达小泡泡 */
.mini-orbs {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
.mini-orb {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--app-border);
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(12px);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12.2px;
  font-weight: 550;
  cursor: pointer;
  box-shadow: var(--app-shadow-xs);
  animation: mini-bob 5.4s ease-in-out infinite;
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.mini-orb:hover {
  animation-play-state: paused;
  border-color: rgba(37, 99, 235, 0.36);
  color: var(--app-primary);
  transform: translateY(-2px);
}
@keyframes mini-bob {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-3px);
  }
}
.mini-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.mini-dot.blue {
  background: #2563eb;
}
.mini-dot.teal {
  background: #059669;
}
.mini-dot.amber {
  background: #d97706;
}
@media (max-width: 900px) {
  .orb-stage {
    grid-template-columns: 1fr;
  }
  .float-1,
  .float-2,
  .float-3 {
    animation: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .float-1,
  .float-2,
  .float-3,
  .mini-orb {
    animation: none;
  }
}
</style>
