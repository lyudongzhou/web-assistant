<template>
  <section class="home">
    <!-- 1. 把系统是干嘛的讲清楚 -->
    <div class="hero">
      <p class="kicker">WebAssistant · 前端 MCP 演示站（示例业务：星河数码店铺后台）</p>
      <h1 class="headline">让现有 Web 系统，平滑进化为 AI 原生工作台</h1>
      <p class="subtitle">
        无需推倒重写老页面，把每个 Vue 页面和业务浮层变成带 UI 界面的前端 MCP。
        你可以先用<strong>温和升级</strong>零成本上线，再一键体验<strong>颠覆升级</strong>的无菜单意图流。
      </p>

      <form class="composer" @submit.prevent="submitPrompt">
        <input
          v-model="draft"
          class="composer-input"
          type="text"
          placeholder="直接说你想干嘛：比如“只看差评预警和库存告急”或“建一个满 300 减 50 的耳机大促”…"
          aria-label="告诉助手你想做什么"
        />
        <button class="composer-btn" type="submit" :disabled="!draft.trim()">
          <span>让 AI 执行</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </div>

    <!-- 2. 两种升级路径可视化对比（由 Shell Ambient MCP 驱动，一键切换） -->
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
            {{ upgradeMode === 'gentle' ? '正在体验温和模式 → 去经营总览' : '切换为温和升级模式体验 →' }}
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
            {{ upgradeMode === 'disruptive' ? '当前正在体验颠覆模式 · 点下方剧本开试' : '切换为颠覆升级模式 →' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 3. 告诉用户进来具体能干嘛（4 个全民秒懂的一键体验剧本） -->
    <div class="scenarios">
      <div class="sec-head">
        <h2>你可以立刻试这 4 件事</h2>
        <span>点任意气泡，自动唤起右下角 AI 助手并在真实页面中执行</span>
      </div>

      <div class="bubble-grid">
        <button
          v-for="item in scenarios"
          :key="item.prompt"
          type="button"
          class="bubble"
          @click="runBubble(item.prompt)"
        >
          <div class="bubble-top">
            <span class="bubble-tag">{{ item.tag }}</span>
            <span class="bubble-sub">{{ item.what }}</span>
          </div>
          <p class="bubble-text">“{{ item.prompt }}”</p>
          <span class="bubble-go" aria-hidden="true">立即体验 →</span>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { triggerAssistantPrompt } from '../utils/assistantTrigger'
import { switchLayoutMode } from '../mcp/overlayStore'
import { upgradeMode } from '../stores/uiMode'

const router = useRouter()
const draft = ref('')

const scenarios = [
  {
    tag: '多浮层 MCP + 注意力焦点',
    what: '边看预警边并排改两款商品',
    prompt: '打开经营总览只看库存告急，同时在旁边开两个改价补货浮层：降噪耳机（补到 500 件）和机械键盘（补到 300 件）',
  },
  {
    tag: '配置扁平化 + 缺参追问',
    what: '一句话配齐 12 项大促活动',
    prompt: '帮我建一个周末限时满 300 减 50 的耳机大促活动，预算 5 万，每人限领 2 张，不和会员折扣叠加',
  },
  {
    tag: '展示扁平化 · 大屏去噪',
    what: '6 大板块只留你关心的 2 块',
    prompt: '经营总览太乱了，今天我只看差评预警和库存告急，其他都藏起来',
  },
  {
    tag: '跨页推理 + 资金安全红线',
    what: '查异常订单并预填 VIP 补偿单',
    prompt: '查一下林知夏的异常订单，并在旁边开一张售后补偿浮层，按黑金 VIP 规则预填 100 元补偿券',
  },
]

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
  switchLayoutMode('gentle')
  void router.push({ name: 'StoreOverview' })
}

function enterDisruptiveMode(): void {
  switchLayoutMode('disruptive')
}
</script>

<style scoped>
.home {
  max-width: 1020px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 36px;
}
.hero {
  max-width: 720px;
  margin: 0 auto;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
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
  margin-top: 24px;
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
.sec-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.sec-head span {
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
