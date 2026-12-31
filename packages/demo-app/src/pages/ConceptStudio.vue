<template>
  <!-- @description 核心理念页：从「后端沉淀实现，前端沉淀语义」出发，阐述界面即语义、克制的上下文秩序、双演进路径与分级人机权责；支持 AI 按主题聚焦展示 -->
  <div class="concept-page">
    <header class="page-head">
      <div class="head-hero-grid">
        <div class="head-meta">
          <span class="eyebrow">01 · 理念探索</span>
          <h1>为什么在 AI 时代，前端反而更重要？</h1>
          <p class="lead">
            前端不是退场了，而是从「给人点击的界面」，进化为「人机共享的语义层」。把沉淀在界面里的业务直觉、流程与边界，变成 AI 能理解、人能掌控的协作空间。
          </p>
        </div>
        <div class="head-art" aria-hidden="true">
          <img src="/images/orb-concept.jpg" alt="" class="head-art-img" />
        </div>
      </div>

      <div class="topic-pills" role="tablist" aria-label="理念主题筛选">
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
      <button type="button" class="focus-reset" @click="resetView()">查看全部 4 个理念板块</button>
    </div>

    <!-- 板块 1：界面即语义 -->
    <section v-if="showTopic('what')" class="block">
      <div class="block-head">
        <span class="block-num">01</span>
        <div>
          <h2>界面即语义：后端沉淀实现，前端沉淀语义</h2>
          <p>一个软件系统天然分为两层：后端守住数据一致性、事务与权限底线，而前端承载着离用户最近的业务语言、流转路径与决策上下文。</p>
        </div>
      </div>

      <div class="vs-grid">
        <article class="vs-card muted">
          <div class="vs-badge">当前的两种割裂</div>
          <h3>绕过界面的黑盒，或盲点像素的脚本</h3>
          <ul>
            <li>纯后端接口调用缺少视觉载体：宽表、多维配置与复杂状态被压成大段文字，人很难一眼核对与微调</li>
            <li>模拟人眼点像素的方式过于脆弱：AI 在猜测按钮位置，而不是真正理解当前页面的业务含义</li>
            <li>前端界面里原本沉淀好的字段关系、校验规则与操作边界，在这两种做法里都被白白浪费了</li>
            <li>产品经理已经能用 AI 直接画出原型，但面向 AI 的前端语义基础设施依然停留在半传统阶段</li>
          </ul>
        </article>

        <article class="vs-card primary">
          <div class="vs-badge">WebAssistant 的探索 · 界面即语义</div>
          <h3>让人看懂的界面，同时也能被 AI 读懂</h3>
          <ul>
            <li>每个页面与交互区块都自带清晰的语义：它负责什么、能执行哪些动作、当前处于什么状态</li>
            <li>AI 不必在黑盒里猜接口，也不必盲点像素，而是直接与界面共享同一套业务语言</li>
            <li>对话负责理解意图、去噪聚焦与准备数据，真实界面负责直观呈现、供人直觉微调</li>
            <li>原本只服务于人类点击的前端资产，自然生长为 AI 时代最贴近业务的协作空间</li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 板块 2：克制的上下文秩序 -->
    <section v-if="showTopic('layers')" class="block">
      <div class="block-head">
        <span class="block-num">02</span>
        <div>
          <h2>克制的上下文秩序与空间协作</h2>
          <p>复杂的业务系统不能把所有能力一股脑倒进对话窗口。好的协作空间像洋葱一样逐层展开，让人与 AI 始终看着同一个焦点。</p>
        </div>
      </div>

      <div class="arch-flow">
        <div class="flow-node">
          <span class="node-k">全局目录</span>
          <strong>先知道「系统里有什么」</strong>
          <span>保持极简的全局视野，不被无关页面的细节淹没</span>
        </div>
        <span class="flow-arrow" aria-hidden="true">⇄</span>
        <div class="flow-node accent">
          <span class="node-k">按需展开</span>
          <strong>走进哪一页，再读哪一页</strong>
          <span>语义随任务路径逐层显现，天然克制上下文噪音</span>
        </div>
        <span class="flow-arrow" aria-hidden="true">⇄</span>
        <div class="flow-node">
          <span class="node-k">共享焦点</span>
          <strong>人机同看同一块画面</strong>
          <span>当前打开了什么、视线落在哪里，双方永远对齐</span>
        </div>
      </div>

      <div class="layer-grid">
        <article class="layer-card">
          <span class="layer-code">L1 · Shell</span>
          <h3>应用外壳（全局视角）</h3>
          <p>承载全局导航、外观与工作形态的切换，决定整个工作台是保持传统结构还是以意图为先。</p>
        </article>
        <article class="layer-card">
          <span class="layer-code">L2 · Stage</span>
          <h3>主舞台（当前核心视野）</h3>
          <p>承载当前主业务视图，天然承接原有页面结构；面对复杂大屏或宽表时，也能按当前任务隐藏无关噪音。</p>
        </article>
        <article class="layer-card">
          <span class="layer-code">L3 · Overlay</span>
          <h3>任务浮层（并发决策单元）</h3>
          <p>把高频决策从冗长的页面跳转中解放出来，不离开当前上下文就能并排展开多个任务卡片协同处理。</p>
        </article>
        <article class="layer-card highlight">
          <span class="layer-code">L4 · Attention Focus</span>
          <h3>共享注意力焦点</h3>
          <p>多任务并行时消除「到底在改哪一个」的歧义：人点选哪块区域，AI 的下一句操作就自然落在哪里。</p>
        </article>
      </div>
    </section>

    <!-- 板块 3：两条演进路径 -->
    <section v-if="showTopic('upgrade-paths')" class="block">
      <div class="block-head">
        <span class="block-num">03</span>
        <div>
          <h2>两条演进路径，同一套语义底座</h2>
          <p>不需要为了拥抱 AI 推倒重来。既可以零打扰地为存量系统注入智能，也可以放开手脚探索下一代交互形态。</p>
        </div>
      </div>

      <div class="vs-grid">
        <article class="vs-card muted">
          <div class="vs-badge">路径 A · 保守升级</div>
          <h3>不惊动习惯，让老系统长出 AI 副驾驶</h3>
          <ul>
            <li>完整保留原有的菜单结构、页面路径与原生表单弹窗，不打断团队已有的操作习惯</li>
            <li>AI 接管繁琐的跨页查找、筛选定位与数据预填，把反复点击的准备过程压缩成一句话</li>
            <li>无需推翻既有组件、权限与校验体系，存量业务可以以最小代价迈入人机协作</li>
            <li>适合稳定运行中的企业系统与中后台，让业务人员零学习成本获得效率红利</li>
          </ul>
        </article>

        <article class="vs-card primary">
          <div class="vs-badge">路径 B · 颠覆重构</div>
          <h3>意图优先，重塑面向 AI 时代的工作台</h3>
          <ul>
            <li>弱化层层嵌套的静态菜单，界面不再是一成不变的固定菜单树，而是随任务收敛的动态视图</li>
            <li>信息按需去噪，只把与当前决策相关的指标、记录与操作浮现在眼前</li>
            <li>多个任务浮层可以并排展开、实时联动，把过去「反复切页」的串行流程变成同屏协作</li>
            <li>适合从零构想或重点革新的 AI-Native 产品体验，探索软件交互的下一形态</li>
          </ul>
        </article>
      </div>
    </section>

    <!-- 板块 4：分级的人机权责 -->
    <section v-if="showTopic('safety')" class="block">
      <div class="block-head">
        <span class="block-num">04</span>
        <div>
          <h2>分级的人机权责，守住协作信任</h2>
          <p>真正好用的协作系统，既不会事事弹窗打扰，也不会越权替人拍板。把自治权与确认权显式沉淀在语义层里。</p>
        </div>
      </div>

      <div class="safety-grid">
        <article class="safety-card">
          <span class="safety-k">缺参追问</span>
          <h3>信息不足，绝不瞎猜</h3>
          <p>当关键条件缺失或存在业务歧义时，AI 主动向人发起简短追问，拿到明确意图后再继续推进。</p>
        </article>
        <article class="safety-card">
          <span class="safety-k">分级自治</span>
          <h3>该自动的自动，该停下的停下</h3>
          <p>浏览查询与低风险批量处理可以顺滑自动完成，不必让人在琐碎重复的点击里疲于奔命。</p>
        </article>
        <article class="safety-card">
          <span class="safety-k">人工拍板</span>
          <h3>关键决策，永远由人落笔</h3>
          <p>涉及资金、价格、发布与不可逆变更的操作，AI 只负责算好、备好、推到眼前，最终确认权始终留在人类手中。</p>
        </article>
      </div>

      <blockquote class="manifesto-quote">
        「后端定义系统的能力上限，前端决定人机协作的信任上限。」
      </blockquote>
    </section>

    <footer class="next-bar">
      <div>
        <strong>认同这套思路？</strong>
        <span>下一步可以查看完整的工程接入指南，或回到首页直接体验真实项目的双形态在线演示。</span>
      </div>
      <div class="next-actions">
        <RouterLink class="next-btn" :to="{ name: 'UsageDocs' }">02 阅读工程接入指南 →</RouterLink>
        <RouterLink class="next-btn primary" :to="{ name: 'Home' }">回到首页体验双形态 Demo →</RouterLink>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

export type ConceptTopicId = 'all' | 'what' | 'layers' | 'upgrade-paths' | 'safety'

const TOPIC_OPTIONS: { id: ConceptTopicId; label: string }[] = [
  { id: 'all', label: '全部理念' },
  { id: 'what', label: '界面即语义' },
  { id: 'layers', label: '克制的上下文秩序' },
  { id: 'upgrade-paths', label: '两条演进路径' },
  { id: 'safety', label: '分级的人机权责' },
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
  /** 聚焦展示某个概念专题（what / layers / upgrade-paths / safety / all），隐藏其余板块 @wa-policy read */
  focusTopic,
  /** 恢复展示全部概念板块 @wa-policy read */
  resetView,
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
.manifesto-quote {
  margin: 4px 0 0;
  padding: 16px 20px;
  border-radius: 14px;
  border-left: 3px solid var(--app-primary);
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.055), rgba(6, 182, 212, 0.04));
  font-size: 14.5px;
  font-weight: 640;
  letter-spacing: -0.01em;
  color: var(--app-text);
  text-align: center;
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
