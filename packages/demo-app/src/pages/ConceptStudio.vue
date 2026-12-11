<template>
  <!-- @description Web-MCP 核心概念页：讲清什么是 Web-MCP、与传统后端 MCP 的差异、Shell+Stage+Overlay+AttentionFocus 四层架构、温和/颠覆双升级路径以及人机协同安全边界；支持 AI 按主题聚焦展示 -->
  <div class="concept-page">
    <header class="page-head">
      <div class="head-hero-grid">
        <div class="head-meta">
          <span class="eyebrow">01 · 核心概念</span>
          <h1>什么是 Web-MCP？</h1>
          <p class="lead">
            把前端页面与业务浮层本身变成「带可视化界面的 MCP 工具」。对话负责理解意图、去噪聚焦与预填数据，真实 UI 负责直观核对与人工拍板。
          </p>
        </div>
        <div class="head-art" aria-hidden="true">
          <img src="/images/orb-concept.jpg" alt="" class="head-art-img" />
        </div>
      </div>

      <div class="topic-pills" role="tablist" aria-label="概念主题筛选">
        <button
          v-for="item in TOPIC_OPTIONS"
          :key="item.id"
          type="button"
          class="topic-pill"
          :class="{ active: activeTopic === item.id }"
          @click="activeTopic = item.id"
        >
          {{ item.label }}
        </button>
      </div>
    </header>

    <div v-if="activeTopic !== 'all'" class="focus-banner">
      <span class="focus-tag">已聚焦</span>
      <span>当前仅展示「{{ currentTopicLabel }}」专题</span>
      <button type="button" class="focus-reset" @click="resetView()">查看全部 4 个概念板块</button>
    </div>

    <!-- 板块 1：传统 MCP vs Web-MCP -->
    <section v-if="showTopic('what')" class="block">
      <div class="block-head">
        <span class="block-num">01</span>
        <div>
          <h2>为什么不是传统聊天机器人，也不是纯文本 MCP？</h2>
          <p>后端 MCP 解决了「模型调接口」，但中后台最难的是「把复杂结果与表单清晰地交给人类确认」。</p>
        </div>
      </div>

      <div class="vs-grid">
        <article class="vs-card muted">
          <div class="vs-badge">传统后端 MCP</div>
          <h3>纯文本 / JSON 交互</h3>
          <ul>
            <li>工具只返回 JSON 或大段 Markdown，宽表与多维配置极难阅读</li>
            <li>用户想微调某个数字，只能继续打字让模型重写整段结果</li>
            <li>涉及改价、退款、发布活动时，缺少直观的二次核对界面</li>
            <li>需要为 AI 单独维护一套后端聚合接口与 Prompt 描述</li>
          </ul>
        </article>

        <article class="vs-card primary">
          <div class="vs-badge">Web-MCP（前端组件即 MCP）</div>
          <h3>带 UI、状态与校验的前端工具</h3>
          <ul>
            <li>每个 Vue 页面与业务浮层直接暴露方法与实时状态给 Agent</li>
            <li>AI 直接把最合适的界面推到眼前，自动去噪、算好并预填表单</li>
            <li>用户可以随时手改任意字段，与 AI 共享同一份页面状态真相源</li>
            <li>老项目现有组件、表单校验与权限体系 100% 复用</li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 板块 2：四层运行时架构 -->
    <section v-if="showTopic('layers')" class="block">
      <div class="block-head">
        <span class="block-num">02</span>
        <div>
          <h2>四层前端 Web-MCP 运行时模型</h2>
          <p>用清晰的层次边界，同时解决「兼容传统路由」与「多任务自由编排」两个看似矛盾的诉求。</p>
        </div>
      </div>

      <div class="arch-flow">
        <div class="flow-node">
          <span class="node-k">Agent Server</span>
          <strong>ReAct 决策 + 业务规则</strong>
          <span>读取 manifest.json + rules/domain.md</span>
        </div>
        <span class="flow-arrow" aria-hidden="true">⇄</span>
        <div class="flow-node accent">
          <span class="node-k">WebSocket + Runtime Bridge</span>
          <strong>唯一真相源（NavigationController）</strong>
          <span>页面 router.push 与 Agent 指令汇入同一条链路</span>
        </div>
        <span class="flow-arrow" aria-hidden="true">⇄</span>
        <div class="flow-node">
          <span class="node-k">Active MCP Tree</span>
          <strong>实时状态上下文上报</strong>
          <span>外壳模式 / 主舞台 / 浮层列表 / 当前焦点</span>
        </div>
      </div>

      <div class="layer-grid">
        <article class="layer-card">
          <span class="layer-code">L1 · Shell Ambient MCP</span>
          <h3>应用外壳层（全局常驻）</h3>
          <p>控制整体布局形态（温和左菜单 / 颠覆无菜单）、全局主题与导航，随时可由按钮或自然语言切换。</p>
        </article>
        <article class="layer-card">
          <span class="layer-code">L2 · Stage MCP</span>
          <h3>主舞台层（永远 1 个 · 对应路由）</h3>
          <p>承载当前主业务页（如经营总览、商品列表），天然兼容老系统路由；支持暴露去噪方法按需隐藏无关模块。</p>
        </article>
        <article class="layer-card">
          <span class="layer-code">L3 · Overlay MCPs</span>
          <h3>原子子浮层（0 ~ N 个并发）</h3>
          <p>将高频弹窗解套为无外壳子 MCP，托管在浮层宿主页内；不切走主舞台即可并排打开多个任务浮窗。</p>
        </article>
        <article class="layer-card highlight">
          <span class="layer-code">L4 · Attention Focus</span>
          <h3>双向注意力焦点</h3>
          <p>解决多浮层并发时的「改哪一个」歧义：点击屏幕浮窗 ↔ 助手焦点栏实时双向同步，未点名指令只作用于当前焦点。</p>
        </article>
      </div>
    </section>

    <!-- 板块 3：两条渐进升级路径 -->
    <section v-if="showTopic('upgrade-paths')" class="block">
      <div class="block-head">
        <span class="block-num">03</span>
        <div>
          <h2>一条架构，两种落地节奏</h2>
          <p>不用二选一：老系统先零成本温和上线，再把高频场景逐步演进为颠覆形态。</p>
        </div>
      </div>

      <div class="vs-grid">
        <article class="vs-card muted">
          <div class="vs-badge">路径 A · 温和升级模式</div>
          <h3>零重构 · 保留左菜单与原生弹窗</h3>
          <ul>
            <li>保留老项目原本的「左 Menu + 列表 + 原生 &lt;el-dialog&gt;/&lt;el-drawer&gt;」</li>
            <li>完全不需要把老弹窗解套，只需在页面里 <code>defineExpose</code> 业务方法</li>
            <li>支持跨页唤起：在 A 页说「新建活动」，自动跳到 B 页并弹开原生抽屉预填</li>
            <li>适合存量中后台快速上线 AI 副驾驶，业务人员零学习成本</li>
          </ul>
        </article>

        <article class="vs-card primary">
          <div class="vs-badge">路径 B · 颠覆升级模式</div>
          <h3>无菜单 · 去噪聚焦 + 多浮层子 MCP</h3>
          <ul>
            <li>收起传统左侧菜单，以意图入口和按需展示取代层层点击</li>
            <li><strong>展示扁平化</strong>：6 大板块大屏一句话隐藏无关模块、裁剪表格列</li>
            <li><strong>配置扁平化</strong>：把高频弹窗解套为子 MCP 浮层，不切页原地弹出并可并排多开</li>
            <li>通过双向注意力焦点，实现「边看大盘边改两款商品 + 建大促」</li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 板块 4：人机协同安全边界 -->
    <section v-if="showTopic('safety')" class="block">
      <div class="block-head">
        <span class="block-num">04</span>
        <div>
          <h2>生产可用的人机协同与安全底线</h2>
          <p>企业级系统最怕 AI 瞎猜乱点。WebAssistant 用显式协议划清「AI 能做什么」与「必须人拍板什么」。</p>
        </div>
      </div>

      <div class="safety-grid">
        <article class="safety-card">
          <span class="safety-k">缺参追问 · ask_user</span>
          <h3>信息不足绝不瞎猜</h3>
          <p>当规则要求必填参数（如大促通知渠道）缺失时，Agent 主动弹出选项卡片追问，拿到明确答复后再执行预填。</p>
        </article>
        <article class="safety-card">
          <span class="safety-k">计划确认 · propose_plan</span>
          <h3>复杂任务先出方案</h3>
          <p>跨页多步任务先展示步骤卡片供确认，支持增量修订计划而不丢失已有进度；单轮步数用尽时优雅暂停而非报错。</p>
        </article>
        <article class="safety-card">
          <span class="safety-k">资金安全红线</span>
          <h3>AI 预填，人工拍板</h3>
          <p>涉及发布活动、修改价格库存、发放退款补偿等写操作，AI 永远只负责弹开界面并算好预填，最终由人在 UI 里核对点击确认。</p>
        </article>
      </div>
    </section>

    <footer class="next-bar">
      <div>
        <strong>看懂思路了？</strong>
        <span>下一步查看完整的包安装、老项目改造与 Agent 部署手册，或直接进实战工作台体验。</span>
      </div>
      <div class="next-actions">
        <RouterLink class="next-btn" :to="{ name: 'UsageDocs' }">02 阅读详细用法指南 →</RouterLink>
        <RouterLink class="next-btn primary" :to="{ name: 'PlaygroundHub' }">03 进入在线实战演练 →</RouterLink>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { openThemeCustomizer, setTheme, type ThemeState } from '../stores/themeStore'

export type ConceptTopicId = 'all' | 'what' | 'layers' | 'upgrade-paths' | 'safety'

const TOPIC_OPTIONS: { id: ConceptTopicId; label: string }[] = [
  { id: 'all', label: '全部概念' },
  { id: 'what', label: '什么是 Web-MCP' },
  { id: 'layers', label: '四层运行时架构' },
  { id: 'upgrade-paths', label: '温和 vs 颠覆路径' },
  { id: 'safety', label: '安全与人机边界' },
]

const route = useRoute()
const activeTopic = ref<ConceptTopicId>('all')

watch(
  () => route.query.topic,
  (val) => {
    const raw = typeof val === 'string' ? val : ''
    if (TOPIC_OPTIONS.some((t) => t.id === raw)) {
      activeTopic.value = raw as ConceptTopicId
    } else if (!raw) {
      activeTopic.value = 'all'
    }
  },
  { immediate: true },
)

const currentTopicLabel = computed(
  () => TOPIC_OPTIONS.find((t) => t.id === activeTopic.value)?.label ?? '全部概念',
)

const showTopic = (id: Exclude<ConceptTopicId, 'all'>) =>
  activeTopic.value === 'all' || activeTopic.value === id

function focusTopic(topic: ConceptTopicId): { topic: ConceptTopicId; label: string } {
  activeTopic.value = TOPIC_OPTIONS.some((t) => t.id === topic) ? topic : 'all'
  return { topic: activeTopic.value, label: currentTopicLabel.value }
}

function resetView(): { restored: true } {
  activeTopic.value = 'all'
  return { restored: true }
}

defineExpose({
  /** 聚焦展示某个概念专题（what / layers / upgrade-paths / safety / all），隐藏其余板块 */
  focusTopic,
  /** 恢复展示全部概念板块 */
  resetView,
  /** Shell MCP 换肤：切换 Dock 与浮层的主题预设、浮层独立皮肤、圆角或宽度 */
  setTheme: (patch: Partial<ThemeState> & { reset?: boolean }) => setTheme(patch),
  /** 打开或关闭右上角外观定制面板 */
  openThemeCustomizer: (open?: boolean) => openThemeCustomizer(open),
})
</script>

<style scoped>
.concept-page {
  max-width: 1040px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 28px;
  padding-bottom: 40px;
}
.page-head {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.head-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.65fr);
  align-items: center;
  gap: 24px;
}
.head-art {
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid rgba(37, 99, 235, 0.14);
  box-shadow: 0 18px 40px -18px rgba(37, 99, 235, 0.24);
  background: #eff6ff;
  aspect-ratio: 16 / 9;
}
.head-art-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
@media (max-width: 760px) {
  .head-hero-grid {
    grid-template-columns: 1fr;
  }
}
.eyebrow {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11.5px;
  font-weight: 650;
  margin-bottom: 8px;
}
.page-head h1 {
  margin: 0;
  font-size: clamp(26px, 3.6vw, 34px);
  font-weight: 750;
  letter-spacing: -0.03em;
  color: var(--app-text);
}
.lead {
  margin: 10px 0 0;
  max-width: 720px;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--app-text-secondary);
}
.topic-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.topic-pill {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--app-border);
  background: rgba(255, 255, 255, 0.8);
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  transition: all 0.16s ease;
}
.topic-pill:hover {
  border-color: rgba(37, 99, 235, 0.35);
  color: var(--app-primary);
}
.topic-pill.active {
  border-color: transparent;
  background: #0f172a;
  color: #fff;
}
.focus-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--app-primary-weak);
  border: 1px solid rgba(37, 99, 235, 0.22);
  font-size: 12.5px;
  color: var(--app-text);
}
.focus-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-primary);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}
.focus-reset {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: var(--app-primary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.block {
  padding: 24px 26px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(18px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.block-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.block-num {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-top: 2px;
}
.block-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.block-head p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.vs-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.vs-card {
  padding: 18px 20px;
  border-radius: 14px;
  border: 1px solid var(--app-border);
}
.vs-card.muted {
  background: rgba(248, 250, 252, 0.85);
}
.vs-card.primary {
  background: rgba(37, 99, 235, 0.045);
  border-color: rgba(37, 99, 235, 0.25);
}
.vs-badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--app-text-secondary);
  font-size: 11px;
  font-weight: 650;
  margin-bottom: 8px;
}
.vs-card.primary .vs-badge {
  background: var(--app-primary);
  color: #fff;
}
.vs-card h3 {
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 650;
  color: var(--app-text);
}
.vs-card ul {
  margin: 0;
  padding-left: 17px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12.8px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.vs-card code {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.06);
  font-size: 11.8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.arch-flow {
  display: grid;
  grid-template-columns: 1fr auto 1.2fr auto 1fr;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.9);
  border: 1px dashed var(--app-border-strong);
}
.flow-node {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.flow-node.accent {
  border-color: rgba(37, 99, 235, 0.35);
  background: rgba(37, 99, 235, 0.045);
}
.node-k {
  font-size: 11px;
  font-weight: 700;
  color: var(--app-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.flow-node strong {
  font-size: 13px;
  color: var(--app-text);
}
.flow-node span:last-child {
  font-size: 11.5px;
  color: var(--app-text-muted);
}
.flow-arrow {
  font-size: 18px;
  color: var(--app-primary);
  font-weight: 700;
  text-align: center;
}
.layer-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.layer-card {
  padding: 16px 18px;
  border-radius: 14px;
  border: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.72);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.layer-card.highlight {
  background: rgba(37, 99, 235, 0.045);
  border-color: rgba(37, 99, 235, 0.28);
}
.layer-code {
  font-size: 11px;
  font-weight: 700;
  color: var(--app-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.layer-card h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  color: var(--app-text);
}
.layer-card p {
  margin: 0;
  font-size: 12.6px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.safety-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.safety-card {
  padding: 16px 18px;
  border-radius: 14px;
  border: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.72);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.safety-k {
  font-size: 11px;
  font-weight: 700;
  color: var(--app-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.safety-card h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  color: var(--app-text);
}
.safety-card p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.62;
  color: var(--app-text-secondary);
}
.next-bar {
  padding: 20px 24px;
  border-radius: 18px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.next-bar strong {
  display: block;
  font-size: 15px;
  color: var(--app-text);
}
.next-bar span {
  font-size: 12.8px;
  color: var(--app-text-secondary);
}
.next-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.next-btn {
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  transition: all 0.16s ease;
}
.next-btn:hover {
  border-color: var(--app-primary);
  color: var(--app-primary);
  transform: translateY(-1px);
}
.next-btn.primary {
  border-color: transparent;
  background: #0f172a;
  color: #fff;
}
.next-btn.primary:hover {
  background: var(--app-primary);
  color: #fff;
}
@media (max-width: 860px) {
  .vs-grid,
  .layer-grid,
  .safety-grid {
    grid-template-columns: 1fr;
  }
  .arch-flow {
    grid-template-columns: 1fr;
  }
  .flow-arrow {
    transform: rotate(90deg);
  }
}
</style>
