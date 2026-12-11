<template>
  <section class="home">
    <!-- 顶部 Hero：一句话讲清定位 + 直达思路或实战 -->
    <div class="hero">
      <p class="kicker">WebAssistant · 前端 Web-MCP 架构与在线演示站</p>
      <h1 class="headline">让现有 Web 系统，平滑进化为 AI 原生工作台</h1>
      <p class="subtitle">
        把每个 Vue 页面与业务浮层变成<strong>带可视化 UI 的前端 MCP</strong>。
        老项目可零解套<strong>温和升级</strong>，新项目可按规范构建无菜单、多浮层的<strong>颠覆体验</strong>。
      </p>

      <div class="hero-links">
        <button type="button" class="hero-pill" @click="scrollToSection('architecture-guide')">
          01 先看 Web-MCP 思路与规范
        </button>
        <button type="button" class="hero-pill primary" @click="scrollToSection('playground')">
          02 直接进入在线实战 ↓
        </button>
      </div>
    </div>

    <!-- 01. 思路介绍：什么是 Web-MCP / 老项目怎么兼容 / 新项目规范 -->
    <ArchitectureGuide @try-mode="onTryMode" />

    <!-- 02. 在线实战模块：星河数码店铺后台（温和 vs 颠覆双模式实时对比） -->
    <section id="playground" class="playground" aria-label="在线实战演练模块">
      <div class="playground-head">
        <div class="section-badge">02 · 在线实战演练 · 星河数码店铺后台</div>
        <h2>亲手对比「温和升级」与「颠覆升级」</h2>
        <p>
          下面是一套真实可交互的电商商家工作台（全部为演示数据）。你可以随时切换两种升级路径，直接输入自然语言或点击专属剧本，感受原生弹窗与多浮层子 MCP 的真实差异。
        </p>
      </div>

      <form class="composer" @submit.prevent="submitPrompt">
        <input
          v-model="draft"
          class="composer-input"
          type="text"
          :placeholder="composerPlaceholder"
          aria-label="告诉助手你想做什么"
        />
        <button class="composer-btn" type="submit" :disabled="!draft.trim()">
          <span>让 AI 执行</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>

      <!-- 两种升级路径可视化对比（由 Shell Ambient MCP 驱动，一键切换） -->
      <div class="mode-cards">
        <div class="mode-card" :class="{ active: upgradeMode === 'gentle' }">
          <div class="mode-head">
            <span class="mode-num">路径 A</span>
            <h2>温和升级模式（零解套 · 原生弹窗）</h2>
          </div>
          <p class="mode-desc">
            保留老项目原本的<strong>左菜单 + 列表 + 原生弹窗/抽屉</strong>，不解套、零侵入，只在右下角挂一个干净的 AI 对话框。
            即使在 A 页面，说一句「新建活动」也能自动跳到 B 页并弹开原生抽屉完成预填。
          </p>
          <div class="mode-actions">
            <button type="button" class="mode-cta" @click="enterGentleMode">
              {{ upgradeMode === 'gentle' ? '当前为温和模式 · 点此去经营总览 →' : '切换为温和升级模式' }}
            </button>
          </div>
        </div>

        <div class="mode-card" :class="{ active: upgradeMode === 'disruptive' }">
          <div class="mode-head">
            <span class="mode-num primary">路径 B</span>
            <h2>颠覆升级模式（无菜单 · 多浮层子 MCP）</h2>
          </div>
          <p class="mode-desc">
            收起传统左侧菜单，支持<strong>大屏按需去噪</strong>，并将高频业务弹窗解套为独立子 MCP 浮层：
            不切走当前页面，即可在旁侧并排打开多个浮层，通过双向注意力焦点精准操控。
          </p>
          <div class="mode-actions">
            <button type="button" class="mode-cta primary" @click="enterDisruptiveMode">
              {{ upgradeMode === 'disruptive' ? '当前为颠覆模式 · 点下方剧本开试' : '切换为颠覆升级模式' }}
            </button>
          </div>
        </div>
      </div>

      <!-- 按当前模式展示专属的「试一试」剧本（两种模式彻底隔离，不互相串台） -->
      <div class="scenarios">
        <div class="sec-head">
          <div class="sec-title-wrap">
            <h2>{{ upgradeMode === 'gentle' ? '温和升级模式 · 试这 4 件事' : '颠覆升级模式 · 试这 4 件事' }}</h2>
            <span class="sec-mode-pill" :class="{ primary: upgradeMode === 'disruptive' }">
              {{ upgradeMode === 'gentle' ? '传统左菜单 + 原生弹窗/抽屉' : '无菜单 + 大屏去噪 + 多浮层子 MCP' }}
            </span>
          </div>
          <span>
            {{
              upgradeMode === 'gentle'
                ? '点任意气泡，自动跳到对应业务页并弹开页面原生弹窗/抽屉预填（不解套）'
                : '点任意气泡，在不离开主舞台的前提下体验去噪聚焦与并排多浮层操控'
            }}
          </span>
        </div>

        <div class="bubble-grid">
          <button
            v-for="item in activeScenarios"
            :key="`${upgradeMode}-${item.tag}`"
            type="button"
            class="bubble"
            @click="runBubble(item.prompt)"
          >
            <div class="bubble-top">
              <span class="bubble-tag" :class="{ gentle: upgradeMode === 'gentle' }">{{ item.tag }}</span>
              <span class="bubble-sub">{{ item.what }}</span>
            </div>
            <p class="bubble-text">“{{ item.prompt }}”</p>
            <span class="bubble-go" aria-hidden="true">立即体验 →</span>
          </button>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ArchitectureGuide from '../components/ArchitectureGuide.vue'
import { triggerAssistantPrompt } from '../utils/assistantTrigger'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import { upgradeMode, type UpgradeMode } from '../stores/uiMode'

interface ScenarioItem {
  tag: string
  what: string
  prompt: string
}

const router = useRouter()
const draft = ref('')

const GENTLE_SCENARIOS: ScenarioItem[] = [
  {
    tag: '跨页原生抽屉 · 缺参追问',
    what: '跳到营销页并弹开原生新建抽屉',
    prompt: '帮我建一个周末限时满 300 减 50 的耳机大促活动，预算 5 万，每人限领 2 张，不和会员折扣叠加',
  },
  {
    tag: '原生编辑弹窗 · 商品改价补货',
    what: '跳到商品列表并弹开原生编辑弹窗',
    prompt: '把星河降噪耳机 Pro 的库存补到 500 件、售价调到 849，跳到商品管理页弹开编辑弹窗帮我填好',
  },
  {
    tag: '原生售后弹窗 · 客诉补偿',
    what: '跳到订单页并弹开原生补偿弹窗',
    prompt: '查一下林知夏的异常订单，跳到订单页弹开售后补偿弹窗，按黑金 VIP 规则预填 100 元补偿券',
  },
  {
    tag: '传统列表 · 对话精准筛选',
    what: '省去手点筛选项，直接过滤表格',
    prompt: '带我去商品管理页，帮我筛选出音频类目的全部商品',
  },
]

const DISRUPTIVE_SCENARIOS: ScenarioItem[] = [
  {
    tag: '多浮层子 MCP · 并排操作',
    what: '边看大盘边并排改两款商品',
    prompt: '打开经营总览只看库存告急，同时在旁边开两个改价补货浮层：降噪耳机（补到 500 件）和机械键盘（补到 300 件）',
  },
  {
    tag: '展示扁平化 · 大屏去噪',
    what: '6 大板块只留你关心的 2 块',
    prompt: '经营总览太乱了，今天我只看差评预警和库存告急，其他都藏起来',
  },
  {
    tag: '旁侧补偿浮层 · 资金安全红线',
    what: '不切走总览，在旁边开 VIP 补偿浮层',
    prompt: '打开经营总览并在旁边给林知夏的异常订单开一张售后补偿浮层，按黑金 VIP 规则预填 100 元补偿券',
  },
  {
    tag: '配置扁平化 · 原地浮层 MCP',
    what: '不跳页，原地弹出大促配置子 MCP 浮层',
    prompt: '帮我建一个周末限时满 300 减 50 的耳机大促活动，预算 5 万，每人限领 2 张，不和会员折扣叠加',
  },
]

const activeScenarios = computed(() =>
  upgradeMode.value === 'gentle' ? GENTLE_SCENARIOS : DISRUPTIVE_SCENARIOS,
)

const composerPlaceholder = computed(() =>
  upgradeMode.value === 'gentle'
    ? '温和模式：直接说你想跳哪页、筛选什么，或弹开哪个原生新建/编辑弹窗…'
    : '颠覆模式：比如“只看差评预警和库存告急”或“原地建一个满 300 减 50 的大促活动”…',
)

function runBubble(prompt: string): void {
  triggerAssistantPrompt(prompt)
}

function submitPrompt(): void {
  const value = draft.value.trim()
  if (!value) return
  triggerAssistantPrompt(value)
  draft.value = ''
}

function enterGentleMode(): void {
  if (upgradeMode.value === 'gentle') {
    void router.push({ name: 'StoreOverview' })
    return
  }
  switchLayoutMode('gentle')
}

function enterDisruptiveMode(): void {
  switchLayoutMode('disruptive')
}

function scrollToSection(id: string): void {
  const el = document.getElementById(id)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onTryMode(mode: UpgradeMode): void {
  switchLayoutMode(mode)
  scrollToSection('playground')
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
.home {
  max-width: 1040px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 44px;
  padding-bottom: 32px;
}
.hero {
  max-width: 740px;
  margin: 0 auto;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hero-links {
  margin-top: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
.hero-pill {
  padding: 9px 18px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.16s var(--app-ease), background 0.16s ease;
}
.hero-pill:hover {
  border-color: var(--app-primary);
  color: var(--app-primary);
  transform: translateY(-1px);
}
.hero-pill.primary {
  border-color: transparent;
  background: #0f172a;
  color: #fff;
}
.hero-pill.primary:hover {
  background: var(--app-primary);
  color: #fff;
}
.playground {
  padding-top: 28px;
  border-top: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.playground-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.section-badge {
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11.5px;
  font-weight: 650;
  letter-spacing: 0.01em;
}
.playground-head h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.playground-head p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--app-text-secondary);
}
.kicker {
  margin: 0 0 12px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-primary);
  letter-spacing: 0.01em;
}
.headline {
  margin: 0;
  font-size: clamp(28px, 4.2vw, 40px);
  font-weight: 700;
  letter-spacing: -0.035em;
  line-height: 1.18;
  color: var(--app-text);
}
.subtitle {
  margin: 14px 0 0;
  font-size: 15px;
  line-height: 1.75;
  color: var(--app-text-secondary);
}
.subtitle strong {
  color: var(--app-text);
  font-weight: 600;
}
.composer {
  margin-top: 0;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 6px 18px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border-strong);
  box-shadow: 0 12px 32px -12px rgba(15, 23, 42, 0.14), 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}
.composer:focus-within {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 4px var(--app-primary-ring), 0 14px 36px -12px rgba(37, 99, 235, 0.18);
}
.composer-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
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
  padding: 10px 18px;
  border: 0;
  border-radius: 999px;
  background: #0f172a;
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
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
.mode-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.mode-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 22px 24px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(16px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.mode-card.active {
  border-color: rgba(37, 99, 235, 0.35);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.08), var(--app-shadow-xs);
}
.mode-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mode-num {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--app-text-secondary);
  font-size: 11px;
  font-weight: 600;
}
.mode-num.primary {
  background: var(--app-primary-weak);
  color: var(--app-primary);
}
.mode-head h2 {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.mode-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--app-text-secondary);
  flex: 1;
}
.mode-desc strong {
  color: var(--app-text);
  font-weight: 600;
}
.mode-cta {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.16s var(--app-ease);
}
.mode-cta:hover {
  border-color: var(--app-primary);
  color: var(--app-primary);
  transform: translateY(-1px);
}
.mode-cta.primary {
  border-color: transparent;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-weight: 600;
}
.scenarios {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.sec-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.sec-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.sec-mode-pill {
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--app-text-secondary);
  font-size: 11.5px;
  font-weight: 600;
}
.sec-mode-pill.primary {
  background: var(--app-primary-weak);
  color: var(--app-primary);
}
.sec-head > span {
  font-size: 12.5px;
  color: var(--app-text-muted);
}
.bubble-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.bubble {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
  transition: transform 0.22s var(--app-ease), border-color 0.2s ease, box-shadow 0.22s var(--app-ease);
}
.bubble:hover {
  transform: translateY(-2px);
  border-color: rgba(37, 99, 235, 0.38);
  box-shadow: 0 12px 28px -12px rgba(37, 99, 235, 0.24);
}
.bubble-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bubble-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11px;
  font-weight: 600;
}
.bubble-tag.gentle {
  background: rgba(15, 23, 42, 0.07);
  color: #334155;
}
.bubble-sub {
  font-size: 11.5px;
  color: var(--app-text-muted);
}
.bubble-text {
  margin: 0;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.55;
  color: var(--app-text);
}
.bubble-go {
  margin-top: auto;
  font-size: 12px;
  font-weight: 600;
  color: var(--app-primary);
  opacity: 0.78;
  transition: opacity 0.16s ease, transform 0.16s var(--app-ease);
}
.bubble:hover .bubble-go {
  opacity: 1;
  transform: translateX(2px);
}
@media (max-width: 820px) {
  .mode-cards,
  .bubble-grid {
    grid-template-columns: 1fr;
  }
}
</style>
