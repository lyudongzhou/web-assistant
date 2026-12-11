<template>
  <section class="home">
    <div class="hero">
      <h1 class="headline">不用翻菜单，直接说你想做什么</h1>
      <p class="subtitle">
        将深层嵌套配置压平为一句话，把信息过载的大页裁剪为你此刻关心的视图。
      </p>

      <form class="composer" @submit.prevent="submitPrompt">
        <input
          v-model="draft"
          class="composer-input"
          type="text"
          placeholder="例如：给支付网关加一条每秒 200 次的限流，或只看费用和异常日志…"
          aria-label="告诉助手你想做什么"
        />
        <button class="composer-btn" type="submit" :disabled="!draft.trim()">
          <span>开始对话</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </div>

    <div class="pillars">
      <div class="pillar">
        <div class="pillar-head">
          <span class="pillar-index">01</span>
          <div>
            <h2 class="pillar-title">配置扁平化</h2>
            <p class="pillar-desc">一句话穿透多层 Tab 与嵌套抽屉，自动翻译并预填复杂参数，提交交给你确认。</p>
          </div>
        </div>
        <div class="bubbles">
          <button
            v-for="item in configBubbles"
            :key="item.prompt"
            type="button"
            class="bubble"
            @click="runBubble(item.prompt)"
          >
            <span class="bubble-tag">{{ item.tag }}</span>
            <span class="bubble-text">“{{ item.prompt }}”</span>
            <span class="bubble-go" aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <div class="pillar">
        <div class="pillar-head">
          <span class="pillar-index">02</span>
          <div>
            <h2 class="pillar-title">展示扁平化</h2>
            <p class="pillar-desc">面对 6 大模块、8 列大表的重型诊断页，按需隐藏无关噪音，只呈现你关心的内容。</p>
          </div>
        </div>
        <div class="bubbles">
          <button
            v-for="item in displayBubbles"
            :key="item.prompt"
            type="button"
            class="bubble"
            @click="runBubble(item.prompt)"
          >
            <span class="bubble-tag">{{ item.tag }}</span>
            <span class="bubble-text">“{{ item.prompt }}”</span>
            <span class="bubble-go" aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>

    <p class="footnote">
      点击任意气泡将自动唤起右下角 AI 助手并驱动真实页面 · 也可以点击顶栏手动对比传统复杂界面
    </p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { triggerAssistantPrompt } from '../utils/assistantTrigger'

interface IntentBubble {
  tag: string
  prompt: string
}

const configBubbles: IntentBubble[] = [
  {
    tag: '主舞台 + 多浮层 MCP',
    prompt: '打开全景诊断只看异常节点，同时在旁边开两个限流浮层：支付网关（200 QPS）和订单服务（150 QPS）',
  },
  {
    tag: '穿透 4 层抽屉',
    prompt: '给支付网关加一条单 IP 每秒 200 次的限流，触发后返回 429 并开启熔断',
  },
  {
    tag: '追问 + 12 项预填',
    prompt: '把订单表实时同步到数仓，手机号做脱敏，延迟超过 10 秒告警',
  },
]

const displayBubbles: IntentBubble[] = [
  {
    tag: '模块级去噪',
    prompt: '全景页太乱了，我只想看资源费用和异常日志',
  },
  {
    tag: '列裁剪 + 异常聚焦',
    prompt: '只看高延迟的异常节点，表格只留节点名、区域和 P99',
  },
  {
    tag: '跨浮层日志对照',
    prompt: '打开配置中心，并在旁边开一个日志速查浮层，只看支付网关的 ERROR',
  },
]

const draft = ref('')

function runBubble(prompt: string): void {
  triggerAssistantPrompt(prompt)
}

function submitPrompt(): void {
  const value = draft.value.trim()
  if (!value) return
  triggerAssistantPrompt(value)
  draft.value = ''
}
</script>

<style scoped>
.home {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 44px;
}
.hero {
  width: 100%;
  max-width: 680px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.headline {
  margin: 0;
  font-size: clamp(28px, 4.4vw, 42px);
  font-weight: 700;
  letter-spacing: -0.035em;
  line-height: 1.18;
  color: var(--app-text);
}
.subtitle {
  margin: 14px 0 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--app-text-secondary);
  max-width: 540px;
}
.composer {
  margin-top: 28px;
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
.pillars {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.pillar {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(16px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
}
.pillar-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.pillar-index {
  flex: 0 0 auto;
  font-family: var(--app-font-mono);
  font-size: 12px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 8px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  margin-top: 2px;
}
.pillar-title {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.pillar-desc {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.bubbles {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bubble {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  width: 100%;
  padding: 14px 36px 14px 16px;
  border: 1px solid var(--app-border);
  border-radius: 16px;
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
.bubble-tag {
  font-family: var(--app-font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--app-primary);
  background: var(--app-primary-weak);
  padding: 2px 8px;
  border-radius: 999px;
}
.bubble-text {
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.55;
  color: var(--app-text);
}
.bubble-go {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%) translateX(-4px);
  font-size: 14px;
  color: var(--app-primary);
  opacity: 0;
  transition: opacity 0.18s ease, transform 0.18s var(--app-ease);
}
.bubble:hover .bubble-go {
  opacity: 1;
  transform: translateY(-50%) translateX(0);
}
.footnote {
  margin: 0;
  font-size: 12px;
  color: var(--app-text-muted);
  text-align: center;
}
@media (max-width: 780px) {
  .pillars {
    grid-template-columns: 1fr;
  }
}
</style>
