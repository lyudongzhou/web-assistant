<template>
  <!-- @description 首页极简意图空间：交互式 Canvas 粒子流光背景 + 中央 AI 意图输入框 + 3D 空间光感主题卡片与快捷直达胶囊 -->
  <section class="intent-space">
    <!-- 中央核心区：极简标语 + 流光意图输入框 -->
    <div class="center-stage">
      <div class="brand-pill">
        <span class="pulse-dot" aria-hidden="true"></span>
        <span>前端组件级 MCP 运行时</span>
        <span class="pill-divider" aria-hidden="true"></span>
        <span class="pill-ver">Web-MCP</span>
      </div>

      <h1 class="headline">
        <span class="headline-accent">WebAssistant</span>
      </h1>
      <p class="tagline">把传统 Web 系统升级为对话驱动的智能前端</p>
      <p class="subtitle">
        每个路由页面、原生弹窗与业务浮层都可以成为独立的 MCP 工具。<strong>AI 负责跨页导航、筛选去噪与表单预填</strong>，你在真实界面里核对并确认提交。
      </p>

      <div class="composer-shell">
        <form class="composer" @submit.prevent="submitPrompt">
          <span class="composer-spark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2.5L14.6 9.4L21.5 12L14.6 14.6L12 21.5L9.4 14.6L2.5 12L9.4 9.4L12 2.5Z"
                fill="url(#wa-spark-grad)"
              />
              <defs>
                <linearGradient id="wa-spark-grad" x1="2.5" y1="2.5" x2="21.5" y2="21.5">
                  <stop stop-color="#2563eb" />
                  <stop offset="0.55" stop-color="#06b6d4" />
                  <stop offset="1" stop-color="#6366f1" />
                </linearGradient>
              </defs>
            </svg>
          </span>
          <input
            v-model="draft"
            class="composer-input"
            type="text"
            :placeholder="activePlaceholder"
            aria-label="告诉 WebAssistant 你想了解什么或做什么"
          />
          <button class="composer-btn" type="submit" :disabled="!draft.trim()">
            <span>发给 AI</span>
            <span class="btn-arrow" aria-hidden="true">→</span>
          </button>
        </form>
      </div>
    </div>

    <!-- 核心入口卡片：理念 + 工程手册 -->
    <div class="orb-stage" aria-label="核心文档入口卡片">
      <button
        v-for="(orb, idx) in PRIMARY_ORBS"
        :key="orb.id"
        type="button"
        class="orb-card"
        :class="[orb.theme, `float-${idx + 1}`]"
        @pointermove="onCardMove($event, orb.id)"
        @pointerleave="onCardLeave(orb.id)"
        :style="cardStyles[orb.id]"
        @click="goRoute(orb.to)"
      >
        <div class="card-spotlight" aria-hidden="true"></div>

        <!-- 定制 3D 玻璃材质视觉画框 -->
        <div class="orb-visual">
          <img :src="orb.image" :alt="orb.title" class="orb-img" loading="eager" />
          <div class="orb-visual-overlay" aria-hidden="true"></div>
          <div class="orb-badges">
            <span class="orb-step">{{ orb.step }}</span>
            <span class="orb-chip">{{ orb.chip }}</span>
          </div>
        </div>

        <div class="orb-body">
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

          <div class="orb-footer">
            <span class="orb-enter">{{ orb.cta }}</span>
            <span class="orb-arrow" aria-hidden="true">→</span>
          </div>
        </div>
      </button>
    </div>

    <!-- 真实项目演示入口：ezBookkeeping 保守改造 vs 颠覆改造 -->
    <section class="demo-showcase" aria-label="ezBookkeeping 真实项目演示入口">
      <div class="demo-showcase-head">
        <div class="demo-head-left">
          <span class="demo-eyebrow">LIVE DEMOS · 真实开源项目改造</span>
          <h2 class="demo-heading">ezBookkeeping 双形态演练入口</h2>
        </div>
        <span class="demo-status-pill is-live">已上线 · 双形态实时体验</span>
      </div>

      <div class="demo-grid">
        <a
          v-for="item in DEMO_ENTRIES"
          :key="item.id"
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
          class="demo-card"
          :class="[item.tone, { 'is-placeholder': !item.url }]"
        >
          <div class="demo-card-top">
            <span class="demo-mode-tag">{{ item.badge }}</span>
            <span class="demo-state-tag" :class="{ 'is-live': Boolean(item.url) }">
              {{ item.url ? '已上线' : '即将上线' }}
            </span>
          </div>

          <h3 class="demo-card-title">{{ item.title }}</h3>
          <p class="demo-card-desc">{{ item.desc }}</p>

          <ul class="demo-points">
            <li v-for="pt in item.points" :key="pt">{{ pt }}</li>
          </ul>

          <div class="demo-card-foot">
            <span v-if="item.url" class="demo-action">
              <span>进入在线演示</span>
              <span aria-hidden="true">↗</span>
            </span>
            <span v-else class="demo-placeholder-cta">服务部署中，上线后即可直接体验</span>
          </div>
        </a>
      </div>
    </section>

    <!-- 底部快捷入口 -->
    <div class="mini-orbs" aria-label="高频直达快捷入口">
      <button
        v-for="(mini, idx) in QUICK_ORBS"
        :key="mini.label"
        type="button"
        class="mini-orb"
        :style="{ animationDelay: `${idx * 0.4}s` }"
        @click="goRoute(mini.to)"
      >
        <span class="mini-dot" :class="mini.tone" aria-hidden="true"></span>
        <span>{{ mini.label }}</span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { triggerAssistantPrompt } from '../utils/assistantTrigger'

interface PrimaryOrb {
  id: string
  step: string
  chip: string
  theme: 'concept' | 'usage'
  image: string
  title: string
  desc: string
  lines: string[]
  cta: string
  to: RouteLocationRaw
}

interface DemoEntry {
  id: string
  tone: 'conservative' | 'disruptive'
  badge: string
  title: string
  desc: string
  points: string[]
  /** 独立演示服务部署完成后填入对应地址即可激活跳转 */
  url?: string
}

const router = useRouter()
const draft = ref('')
const tickerIndex = ref(0)

const cardStyles = reactive<Record<string, Record<string, string>>>({})

function onCardMove(e: PointerEvent, id: string): void {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const px = (e.clientX - rect.left) / rect.width
  const py = (e.clientY - rect.top) / rect.height
  const rx = (0.5 - py) * 7
  const ry = (px - 0.5) * 8
  cardStyles[id] = {
    '--mx': `${(px * 100).toFixed(1)}%`,
    '--my': `${(py * 100).toFixed(1)}%`,
    '--spot-opacity': '1',
    transform: `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-6px) scale(1.012)`,
  }
}

function onCardLeave(id: string): void {
  cardStyles[id] = {
    '--spot-opacity': '0',
    transform: '',
  }
}

const PLACEHOLDERS = [
  'Web-MCP 和传统后端 MCP 有什么区别？',
  '老项目不改原有弹窗，怎么 4 步零重构接入？',
  '怎么用 @wa-policy 区分自动执行和人工确认？',
  '如何用本地 Cursor / Claude 通过 MCP 控制页面？',
  '把助手换成暗夜极客风，圆角调锐利一点',
]

const activePlaceholder = computed(() => PLACEHOLDERS[tickerIndex.value % PLACEHOLDERS.length])

const PRIMARY_ORBS: PrimaryOrb[] = [
  {
    id: 'concept',
    step: '01 · 架构范式',
    chip: '核心理念',
    theme: 'concept',
    image: '/images/orb-concept.jpg',
    title: '为什么是 Web-MCP？',
    desc: '从纯文本工具调用到「UI 即工具」：四层前端运行时模型、双升级路径与人机安全边界。',
    lines: [
      '💬 Web-MCP 和传统后端 MCP 的本质差异在哪？',
      '💬 Shell + Stage + Overlay 四层运行时如何协同？',
      '💬 浏览器端按页切片如何避免上下文爆炸？',
    ],
    cta: '探索架构全景',
    to: { name: 'ConceptStudio' },
  },
  {
    id: 'usage',
    step: '02 · 工程手册',
    chip: '接入与扩展',
    theme: 'usage',
    image: '/images/orb-usage.jpg',
    title: '接入、定制与生产部署',
    desc: '老项目零重构接入、Manifest v2 自动分析、@wa-policy 执行策略、本地 MCP / CLI 与公网部署。',
    lines: [
      '💬 老项目不拆原有弹窗，如何快速零侵入上线？',
      '💬 如何通过 @wa-policy 定义自动批量与人工确认策略？',
      '💬 本地 Cursor / wa CLI 与线上 Agent Server 如何选择？',
    ],
    cta: '阅读工程手册',
    to: { name: 'UsageDocs' },
  },
]

const DEMO_ENTRIES: DemoEntry[] = [
  {
    id: 'ezbk-conservative',
    tone: 'conservative',
    badge: '保守修改 · 温和升级',
    title: 'ezBookkeeping 保守改造版',
    desc: '基于开源个人记账项目 ezBookkeeping，完整保留原有菜单、路由与原生表单，仅通过 defineExpose 与策略标注接入 WebAssistant。',
    points: [
      '零 UI 重构：老界面与业务流程原样保留',
      'AI 负责跨页导航、筛选查询与记账表单预填',
      '关键入账与修改通过 confirm 策略交由人工确认',
    ],
    url: 'http://47.98.173.30:8088/desktop.html',
  },
  {
    id: 'ezbk-disruptive',
    tone: 'disruptive',
    badge: '颠覆修改 · AI-Native',
    title: 'ezBookkeeping 颠覆改造版',
    desc: '以对话与意图驱动重构 ezBookkeeping 交互形态：弱化繁琐菜单跳转，围绕动态聚焦报表、任务浮层与批量自动策略打造下一代财务工作台。',
    points: [
      '意图优先：一句话直达账单分析与多维收支视图',
      '支持账单附件解析与 batch-auto 批量自动归类记账',
      '独立业务浮层并发协作，保留人机协同安全边界',
    ],
    url: 'http://47.98.173.30:8088/ai.html',
  },
]

const QUICK_ORBS: { label: string; tone: 'blue' | 'teal' | 'amber'; to: RouteLocationRaw }[] = [
  { label: '四层架构图', tone: 'blue', to: { name: 'ConceptStudio', query: { topic: 'layers' } } },
  { label: '安装哪些包', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'packages' } } },
  { label: '老项目接入步骤', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'legacy' } } },
  { label: 'Manifest v2 与策略', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'manifest' } } },
  { label: '本地 MCP 与服务端部署', tone: 'teal', to: { name: 'UsageDocs', query: { section: 'deploy' } } },
  { label: '样式定制与无头扩展', tone: 'blue', to: { name: 'UsageDocs', query: { section: 'customize' } } },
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
</script>

<style scoped>
.intent-space {
  position: relative;
  min-height: calc(100vh - 104px);
  max-width: 1140px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 32px;
  padding: 14px 0 42px;
}

.center-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 760px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.brand-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(37, 99, 235, 0.14);
  box-shadow: 0 4px 16px -6px rgba(37, 99, 235, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-secondary);
  margin-bottom: 18px;
}

.pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--app-primary);
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.18);
  animation: pulse-ring 2.4s ease-in-out infinite;
}

@keyframes pulse-ring {
  0%, 100% {
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.18);
  }
  50% {
    box-shadow: 0 0 0 7px rgba(6, 182, 212, 0.08);
  }
}

.pill-divider {
  width: 1px;
  height: 11px;
  background: rgba(15, 23, 42, 0.14);
}

.pill-ver {
  background: linear-gradient(135deg, #2563eb, #06b6d4);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-weight: 700;
}

.headline {
  margin: 0;
  font-size: clamp(38px, 5.6vw, 58px);
  font-weight: 820;
  letter-spacing: -0.045em;
  line-height: 1.08;
  color: var(--app-text);
}

.tagline {
  margin: 12px 0 0;
  font-size: clamp(18px, 2.4vw, 23px);
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--app-text);
}

.headline-accent {
  background: linear-gradient(120deg, #2563eb 0%, #0891b2 45%, #4f46e5 85%, #2563eb 100%);
  background-size: 220% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: text-shimmer 7s linear infinite;
}

@keyframes text-shimmer {
  to {
    background-position: 220% center;
  }
}

.subtitle {
  margin: 16px 0 0;
  font-size: 15.5px;
  line-height: 1.75;
  color: var(--app-text-secondary);
  max-width: 680px;
}

.subtitle strong {
  color: var(--app-text);
  font-weight: 650;
}

/* 流光边框命令输入框 */
.composer-shell {
  position: relative;
  margin-top: 26px;
  width: 100%;
  padding: 1.5px;
  border-radius: 999px;
  background: linear-gradient(
    120deg,
    rgba(37, 99, 235, 0.28),
    rgba(6, 182, 212, 0.24),
    rgba(99, 102, 241, 0.22),
    rgba(37, 99, 235, 0.28)
  );
  background-size: 200% 200%;
  box-shadow:
    0 22px 48px -18px rgba(37, 99, 235, 0.22),
    0 4px 14px -4px rgba(15, 23, 42, 0.08);
  transition: transform 0.22s var(--app-ease), box-shadow 0.22s ease;
  animation: border-flow 6s ease infinite;
}

.composer-shell:focus-within {
  transform: translateY(-1px);
  box-shadow:
    0 0 0 4px rgba(37, 99, 235, 0.14),
    0 26px 56px -16px rgba(37, 99, 235, 0.3);
}

@keyframes border-flow {
  0%, 100% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
}

.composer {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 7px 7px 18px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(24px) saturate(180%);
}

.composer-spark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  opacity: 0.9;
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
  padding: 11px 22px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
  color: #fff;
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 16px -6px rgba(15, 23, 42, 0.45);
  transition: transform 0.18s var(--app-ease), background 0.18s ease, box-shadow 0.18s ease, opacity 0.16s ease;
}

.composer-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #2563eb 0%, #0891b2 100%);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px -6px rgba(37, 99, 235, 0.48);
}

.composer-btn:hover:not(:disabled) .btn-arrow {
  transform: translateX(2px);
}

.btn-arrow {
  transition: transform 0.18s var(--app-ease);
}

.composer-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

/* 核心 3D 空间主题卡片（2 列居中） */
.orb-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 920px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
}

.orb-card {
  --mx: 50%;
  --my: 50%;
  --spot-opacity: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 0;
  overflow: hidden;
  border-radius: 24px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(22px) saturate(170%);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow:
    0 18px 42px -20px rgba(15, 23, 42, 0.16),
    0 2px 6px rgba(15, 23, 42, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
  transition: transform 0.24s var(--app-ease), border-color 0.22s ease, box-shadow 0.26s ease;
  will-change: transform;
}

.card-spotlight {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  opacity: var(--spot-opacity);
  background: radial-gradient(
    320px circle at var(--mx) var(--my),
    rgba(255, 255, 255, 0.55),
    transparent 65%
  );
  transition: opacity 0.24s ease;
}

.float-1 {
  animation: orb-float 7.2s ease-in-out infinite;
}
.float-2 {
  animation: orb-float 8s ease-in-out infinite -2.4s;
}
.float-3 {
  animation: orb-float 6.8s ease-in-out infinite -4.6s;
}

.orb-card:hover {
  animation-play-state: paused;
  border-color: rgba(37, 99, 235, 0.32);
  box-shadow:
    0 28px 56px -20px rgba(37, 99, 235, 0.22),
    0 6px 18px -6px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.95);
}

.orb-card.usage:hover {
  border-color: rgba(5, 150, 105, 0.34);
  box-shadow:
    0 28px 56px -20px rgba(5, 150, 105, 0.2),
    0 6px 18px -6px rgba(15, 23, 42, 0.08);
}

.orb-card.playground:hover {
  border-color: rgba(217, 119, 6, 0.36);
  box-shadow:
    0 28px 56px -20px rgba(217, 119, 6, 0.22),
    0 6px 18px -6px rgba(15, 23, 42, 0.08);
}

@keyframes orb-float {
  0%, 100% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(-6px);
  }
}

.orb-visual {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: linear-gradient(145deg, #eff6ff, #f8fafc);
  border-bottom: 1px solid rgba(15, 23, 42, 0.05);
}

.orb-card.usage .orb-visual {
  background: linear-gradient(145deg, #ecfdf5, #f8fafc);
}

.orb-card.playground .orb-visual {
  background: linear-gradient(145deg, #fff7ed, #f8fafc);
}

.orb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.6s var(--app-ease);
}

.orb-card:hover .orb-img {
  transform: scale(1.06);
}

.orb-visual-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.05) 0%,
    rgba(255, 255, 255, 0) 58%,
    rgba(255, 255, 255, 0.65) 100%
  );
  pointer-events: none;
}

.orb-badges {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  z-index: 1;
}

.orb-step {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.9);
  font-size: 11px;
  font-weight: 700;
  color: var(--app-primary);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}

.orb-card.usage .orb-step {
  color: #059669;
}

.orb-card.playground .orb-step {
  color: #d97706;
}

.orb-chip {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.68);
  backdrop-filter: blur(10px);
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
}

.orb-body {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 20px 18px;
}

.orb-title {
  margin: 0;
  font-size: 18px;
  font-weight: 740;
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
  margin-top: 2px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(248, 250, 252, 0.85);
  border: 1px solid rgba(15, 23, 42, 0.06);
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

.orb-footer {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.8px;
  font-weight: 650;
  color: var(--app-text);
}

.orb-enter {
  opacity: 0.82;
  transition: opacity 0.18s ease, color 0.18s ease;
}

.orb-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.05);
  color: var(--app-text);
  transition: transform 0.2s var(--app-ease), background 0.2s ease, color 0.2s ease;
}

.orb-card:hover .orb-enter {
  opacity: 1;
  color: var(--app-primary);
}

.orb-card.usage:hover .orb-enter {
  color: #059669;
}

.orb-card.playground:hover .orb-enter {
  color: #d97706;
}

.orb-card:hover .orb-arrow {
  transform: translateX(3px);
  background: var(--app-primary);
  color: #fff;
}

.orb-card.usage:hover .orb-arrow {
  background: #059669;
}

.orb-card.playground:hover .orb-arrow {
  background: #d97706;
}

/* 底部高频直达小胶囊 */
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
  padding: 7px 15px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(14px);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12.2px;
  font-weight: 560;
  cursor: pointer;
  box-shadow: 0 4px 14px -6px rgba(15, 23, 42, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  animation: mini-bob 5.6s ease-in-out infinite;
  transition: border-color 0.18s ease, color 0.18s ease, transform 0.18s var(--app-ease), box-shadow 0.18s ease, background 0.18s ease;
}

.mini-orb:hover {
  animation-play-state: paused;
  background: rgba(255, 255, 255, 0.96);
  border-color: rgba(37, 99, 235, 0.36);
  color: var(--app-primary);
  transform: translateY(-2px);
  box-shadow: 0 10px 22px -8px rgba(37, 99, 235, 0.24);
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
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
}

.mini-dot.teal {
  background: #059669;
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.15);
}

.mini-dot.amber {
  background: #d97706;
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.15);
}

/* 真实开源项目演示占位入口：ezBookkeeping 保守改造 vs 颠覆改造 */
.demo-showcase {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 920px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.demo-showcase-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 0 4px;
}

.demo-head-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.demo-eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--app-primary);
}

.demo-heading {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--app-text);
  letter-spacing: -0.02em;
}

.demo-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #b45309;
  background: rgba(254, 243, 199, 0.85);
  border: 1px solid rgba(217, 119, 6, 0.24);
  backdrop-filter: blur(12px);
}

.demo-status-pill.is-live {
  color: #047857;
  background: rgba(209, 250, 229, 0.88);
  border-color: rgba(16, 185, 129, 0.28);
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.demo-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 22px;
  border-radius: 22px;
  border: 1px solid rgba(15, 23, 42, 0.09);
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(20px) saturate(160%);
  text-decoration: none;
  color: inherit;
  cursor: pointer;
  box-shadow:
    0 14px 32px -22px rgba(15, 23, 42, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
  transition: border-color 0.22s ease, transform 0.22s ease, box-shadow 0.22s ease;
}

.demo-card.is-placeholder {
  border-style: dashed;
  cursor: default;
}

.demo-card:not(.is-placeholder):hover {
  transform: translateY(-4px);
  border-color: rgba(37, 99, 235, 0.35);
  box-shadow: 0 22px 40px -20px rgba(37, 99, 235, 0.22);
}

.demo-card.conservative {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.88), rgba(236, 253, 245, 0.66));
}

.demo-card.disruptive {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.88), rgba(238, 242, 255, 0.72));
}

.demo-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.demo-mode-tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
}

.demo-card.conservative .demo-mode-tag {
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
}

.demo-card.disruptive .demo-mode-tag {
  background: rgba(79, 70, 229, 0.14);
  color: #4338ca;
}

.demo-state-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.05);
}

.demo-state-tag.is-live {
  color: #047857;
  background: rgba(16, 185, 129, 0.12);
}

.demo-card-title {
  margin: 2px 0 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--app-text);
  letter-spacing: -0.015em;
}

.demo-card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}

.demo-points {
  margin: 2px 0 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--app-text-secondary);
}

.demo-card-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid rgba(15, 23, 42, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.demo-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--app-primary);
  text-decoration: none;
}

.demo-placeholder-cta {
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-muted);
}

@media (max-width: 920px) {
  .orb-stage,
  .demo-grid {
    grid-template-columns: 1fr;
  }
  .float-1,
  .float-2,
  .float-3 {
    animation: none;
  }
}

@media (max-width: 640px) {
  .intent-space {
    gap: 22px;
    padding: 8px 0 28px;
    min-height: auto;
    justify-content: flex-start;
  }
  .brand-pill {
    font-size: 11px;
    padding: 5px 11px;
    margin-bottom: 12px;
  }
  .subtitle {
    font-size: 13.5px;
  }
  .composer-shell {
    margin-top: 18px;
  }
  .composer {
    padding: 5px 5px 5px 14px;
    gap: 6px;
  }
  .composer-input {
    font-size: 13.5px;
  }
  .composer-btn {
    padding: 9px 14px;
    font-size: 12.5px;
  }
  .orb-body {
    padding: 14px 16px 16px;
  }
  .mini-orbs {
    gap: 8px;
  }
  .mini-orb {
    padding: 6px 12px;
    font-size: 11.8px;
    animation: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .float-1,
  .float-2,
  .float-3,
  .mini-orb,
  .pulse-dot,
  .headline-accent,
  .composer-shell {
    animation: none;
  }
}
</style>
