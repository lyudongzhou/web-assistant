<template>
  <section id="architecture-guide" class="guide-section" aria-label="Web-MCP 设计思路与接入规范">
    <div class="section-header">
      <div class="section-badge">01 · 设计思路与工程规范</div>
      <h2>从「传统页面」到「Web-MCP」的演进方法</h2>
      <p>
        先用 2 分钟了解什么是 Web-MCP、老项目如何零侵入兼容，以及新项目怎么按 AI-Native 规范开发，再到下方实战区亲手体验。
      </p>
    </div>

    <!-- 3 个专题切换 Tab -->
    <div class="tab-bar" role="tablist" aria-label="架构与规范主题">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="tab-btn"
        :class="{ active: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="activeTab = tab.id"
      >
        <span class="tab-num">{{ tab.num }}</span>
        <span class="tab-copy">
          <strong>{{ tab.title }}</strong>
          <span>{{ tab.sub }}</span>
        </span>
      </button>
    </div>

    <!-- Tab 1：什么是 Web-MCP -->
    <div v-if="activeTab === 'what'" class="panel" role="tabpanel">
      <div class="panel-grid two-col">
        <div class="compare-box">
          <div class="box-kicker">核心本质</div>
          <h3>传统 MCP 只有「工具」，Web-MCP 是「带界面的工具」</h3>
          <p class="box-desc">
            传统 MCP Server 把后端接口包装成纯文本/JSON 工具给大模型调用，结果往往是一大段冷冰冰的文字。
            <strong>Web-MCP 把前端 Vue 页面和业务浮层本身变成 MCP</strong>——Agent 不仅能读状态、调方法，还能直接把最合适的可视化 UI 推到用户眼前，让用户在真实界面里核对、微调并拍板。
          </p>

          <div class="vs-grid">
            <div class="vs-card muted">
              <div class="vs-label">传统后端 MCP</div>
              <ul>
                <li>仅返回 JSON / Markdown 文本</li>
                <li>复杂表单与多维表格难以在聊天框里核对</li>
                <li>写操作缺少可视化二次确认界面</li>
              </ul>
            </div>
            <div class="vs-card highlight">
              <div class="vs-label">Web-MCP（前端组件即 MCP）</div>
              <ul>
                <li>页面与浮层自带交互 UI、校验与状态</li>
                <li>对话负责「去噪聚焦 + 预填」，UI 负责「直观确认」</li>
                <li>支持同一工作台内多浮层并发协作</li>
              </ul>
            </div>
          </div>
        </div>

        <div class="arch-box">
          <div class="box-kicker">三层运行时架构</div>
          <h3>Shell + Stage + Overlay + 双向注意力焦点</h3>
          <div class="layer-stack">
            <div class="layer-item">
              <span class="layer-tag">L1 · Shell Ambient MCP</span>
              <strong>应用外壳层（全局常驻）</strong>
              <p>管理升级模式（温和左菜单 / 颠覆无菜单）、全局主题与导航，随时可由按钮或对话一键切换。</p>
            </div>
            <div class="layer-item">
              <span class="layer-tag">L2 · Stage MCP</span>
              <strong>主舞台层（永远 1 个，对应路由）</strong>
              <p>承接传统路由页面（如经营总览、商品列表），天然兼容老系统，支持按需隐藏无关模块实现「展示扁平化」。</p>
            </div>
            <div class="layer-item accent">
              <span class="layer-tag">L3 · Overlay MCPs + Attention Focus</span>
              <strong>子浮层（0~N 个并发）+ 双向焦点</strong>
              <p>把高频弹窗解套为无外壳原子浮层，不切走主舞台即可并排多开；点击任意浮窗与助手焦点栏双向同步，彻底消除「改哪一个」的指代歧义。</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 2：老项目怎么兼容 -->
    <div v-else-if="activeTab === 'legacy'" class="panel" role="tabpanel">
      <div class="panel-grid two-col">
        <div class="steps-col">
          <div class="box-kicker">零重构 · 3 步上线</div>
          <h3>保留原有路由、左菜单与原生弹窗，只需「暴露方法 + 挂浮窗」</h3>
          <p class="box-desc">
            面对存量中后台，不需要推倒重写，也不需要把老代码里的 <code>&lt;el-dialog&gt;</code> / <code>&lt;el-drawer&gt;</code> 解套。
            按下面 3 步即可完成<strong>温和升级</strong>：哪怕用户在 A 页面，说一句话也能自动跳去 B 页面并弹开原生弹窗填好表单。
          </p>

          <ol class="step-list">
            <li>
              <span class="step-idx">1</span>
              <div>
                <strong>页面内用 <code>defineExpose</code> 暴露业务动作</strong>
                <p>把老页面原本就有的「打开新建抽屉」「筛选表格」「编辑弹窗」封装成带 TS 类型与 JSDoc 注释的方法暴露出去。</p>
              </div>
            </li>
            <li>
              <span class="step-idx">2</span>
              <div>
                <strong>在 <code>wc.pages.json</code> 登记页面并执行静态分析</strong>
                <p>运行 <code>pnpm analyze</code>，分析器自动扫描组件暴露的方法、参数类型与业务规则，产出 <code>manifest.json</code> 供 Agent Server 读取。</p>
              </div>
            </li>
            <li>
              <span class="step-idx">3</span>
              <div>
                <strong>在宿主应用挂载 <code>&lt;HostAssistantDock&gt;</code></strong>
                <p>将现有 Vue Router 实例传入运行时桥接，右下角即刻出现 AI 助手，直接驱动老页面跳转与方法调用。</p>
              </div>
            </li>
          </ol>

          <div class="panel-cta">
            <button type="button" class="cta-btn" @click="emit('tryMode', 'gentle')">
              切到温和升级模式，去下方实战区体验 →
            </button>
          </div>
        </div>

        <div class="code-col">
          <div class="code-card">
            <div class="code-head">
              <span>1. 老页面零侵入暴露原生抽屉</span>
              <code>CampaignCenter.vue</code>
            </div>
            <pre><code>// 原有的 &lt;el-drawer&gt; 与表单逻辑完全不动
defineExpose({
  /** 打开新建活动抽屉并预填参数（不自动提交） */
  openCreateDrawer(preset: CampaignPreset) {
    Object.assign(form, preset)
    drawerVisible.value = true
    return { open: true, form }
  },
})</code></pre>
          </div>

          <div class="code-card">
            <div class="code-head">
              <span>2. 登记页面清单，自动生成 manifest</span>
              <code>wc.pages.json</code>
            </div>
            <pre><code>{
  "framework": "vue",
  "rules": ["rules/domain.md"],
  "pages": [
    { "name": "CampaignCenter", "tag": "campaign-center", "path": "/campaigns", "component": "src/pages/CampaignCenter.vue" }
  ]
}</code></pre>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 3：新项目有啥规范 -->
    <div v-else class="panel" role="tabpanel">
      <div class="panel-grid spec-layout">
        <div class="spec-cards">
          <div class="spec-item">
            <span class="spec-num">01</span>
            <div>
              <strong>业务组件原子化 &amp; 容器解套</strong>
              <p>高频表单（改价、补偿、建活动）写成无弹窗外壳的纯组件；既可嵌在传统弹窗里，也能直接托管到 <code>OverlayHost</code> 实现原地并发多开。</p>
            </div>
          </div>
          <div class="spec-item">
            <span class="spec-num">02</span>
            <div>
              <strong>展示扁平化协议（按需去噪）</strong>
              <p>复杂总览页与宽表页统一暴露 <code>focusModules(ids)</code>、<code>focusLowStock({ columns })</code> 与 <code>resetView()</code>，让 AI 帮用户藏掉 80% 噪音。</p>
            </div>
          </div>
          <div class="spec-item">
            <span class="spec-num">03</span>
            <div>
              <strong>实时上报 Active MCP Tree</strong>
              <p>通过 <code>reportData('active-mcp-tree', ...)</code> 持续同步外壳模式、当前主舞台、活着的浮层列表及 <code>currentFocus</code>，让模型时刻具备全局视野。</p>
            </div>
          </div>
          <div class="spec-item">
            <span class="spec-num">04</span>
            <div>
              <strong>业务规则声明化（<code>rules/domain.md</code>）</strong>
              <p>把缺参追问策略（<code>ask_user</code>）、赔付标准、资金安全红线沉淀在 Markdown 规则文件里，不硬编码在提示词碎片中。</p>
            </div>
          </div>
          <div class="spec-item">
            <span class="spec-num">05</span>
            <div>
              <strong>人机协同底线：AI 预填，人工拍板</strong>
              <p>所有涉及发布、改价、退款、发券的写操作，AI 永远只负责打开界面、算好并填满数据，最终由人在可视界面核对后点击确认。</p>
            </div>
          </div>
        </div>

        <div class="code-col">
          <div class="code-card">
            <div class="code-head">
              <span>状态上报：Active MCP Tree</span>
              <code>overlayStore.ts</code>
            </div>
            <pre><code>reportData('active-mcp-tree', {
  shell: { layoutMode: 'disruptive', sidebarVisible: false },
  stage: { tag: 'store-overview', title: '经营总览' },
  currentFocus: { id: 'ov-1', kind: 'sku-adjust' },
  overlays: [
    { instanceId: 'ov-1', kind: 'sku-adjust', state: { price: 899, stock: 500 } },
    { instanceId: 'ov-2', kind: 'campaign-create', state: { budget: 50000 } },
  ],
})</code></pre>
          </div>

          <div class="code-card">
            <div class="code-head">
              <span>业务规则：缺参追问 + 资金红线</span>
              <code>rules/domain.md</code>
            </div>
            <pre><code>- 未说明通知渠道时，先 ask_user(['短信', '站内信', '微信服务通知'])
- disruptive 模式不跳页，直接 openOverlay({ kind: 'campaign-create' })
- 资金安全红线：绝不宣称「已发布」，提醒人工核对后点击确认</code></pre>
          </div>

          <div class="panel-cta">
            <button type="button" class="cta-btn primary" @click="emit('tryMode', 'disruptive')">
              切到颠覆升级模式，去下方实战区体验 →
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { UpgradeMode } from '../stores/uiMode'

const emit = defineEmits<{
  tryMode: [mode: UpgradeMode]
}>()

type GuideTab = 'what' | 'legacy' | 'spec'

const activeTab = ref<GuideTab>('what')

const tabs: { id: GuideTab; num: string; title: string; sub: string }[] = [
  { id: 'what', num: '01', title: '什么是 Web-MCP', sub: '组件即工具 · 三层架构' },
  { id: 'legacy', num: '02', title: '老项目怎么兼容', sub: '零解套 · 3 步温和升级' },
  { id: 'spec', num: '03', title: '新项目开发规范', sub: '原子浮层 · AI-Native 约定' },
]
</script>

<style scoped>
.guide-section {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.section-header {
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
.section-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.section-header p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--app-text-secondary);
}
.tab-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.tab-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 16px;
  border-radius: 14px;
  border: 1px solid var(--app-border);
  background: rgba(255, 255, 255, 0.72);
  color: var(--app-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease, transform 0.16s var(--app-ease);
}
.tab-btn:hover {
  border-color: rgba(37, 99, 235, 0.3);
  transform: translateY(-1px);
}
.tab-btn.active {
  background: var(--app-surface);
  border-color: rgba(37, 99, 235, 0.42);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.08), var(--app-shadow-xs);
}
.tab-num {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.06);
  color: var(--app-text-secondary);
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.tab-btn.active .tab-num {
  background: var(--app-primary);
  color: #fff;
}
.tab-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.tab-copy strong {
  font-size: 14px;
  font-weight: 650;
  color: var(--app-text);
}
.tab-copy span {
  font-size: 11.5px;
  color: var(--app-text-muted);
}
.panel {
  padding: 22px 24px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(18px);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
}
.panel-grid.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  align-items: start;
}
.panel-grid.spec-layout {
  display: grid;
  grid-template-columns: 1.12fr 0.88fr;
  gap: 24px;
  align-items: start;
}
.box-kicker {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--app-primary);
  margin-bottom: 6px;
}
.panel h3 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.4;
  color: var(--app-text);
}
.box-desc {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--app-text-secondary);
}
.box-desc code,
.step-list code,
.spec-item code {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.06);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #0f172a;
}
.vs-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.vs-card {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--app-border);
}
.vs-card.muted {
  background: rgba(248, 250, 252, 0.85);
}
.vs-card.highlight {
  background: rgba(37, 99, 235, 0.045);
  border-color: rgba(37, 99, 235, 0.24);
}
.vs-label {
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--app-text);
}
.vs-card.highlight .vs-label {
  color: var(--app-primary);
}
.vs-card ul {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--app-text-secondary);
}
.layer-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.layer-item {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.72);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.layer-item.accent {
  background: rgba(37, 99, 235, 0.045);
  border-color: rgba(37, 99, 235, 0.28);
}
.layer-tag {
  font-size: 11px;
  font-weight: 700;
  color: var(--app-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.layer-item strong {
  font-size: 13.5px;
  color: var(--app-text);
}
.layer-item p {
  margin: 0;
  font-size: 12.2px;
  line-height: 1.55;
  color: var(--app-text-secondary);
}
.step-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.step-list li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.step-idx {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #0f172a;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  margin-top: 2px;
}
.step-list strong {
  display: block;
  font-size: 13.5px;
  color: var(--app-text);
  margin-bottom: 3px;
}
.step-list p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--app-text-secondary);
}
.spec-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.spec-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.72);
}
.spec-num {
  flex: 0 0 auto;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-top: 2px;
}
.spec-item strong {
  display: block;
  font-size: 13.5px;
  color: var(--app-text);
  margin-bottom: 3px;
}
.spec-item p {
  margin: 0;
  font-size: 12.2px;
  line-height: 1.58;
  color: var(--app-text-secondary);
}
.code-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.code-card {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #0f172a;
  color: #e2e8f0;
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.05);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11.5px;
  color: #cbd5e1;
}
.code-head code {
  color: #93c5fd;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}
.code-card pre {
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  font-size: 11.8px;
  line-height: 1.62;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.panel-cta {
  margin-top: 14px;
}
.cta-btn {
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--app-border-strong);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.16s var(--app-ease);
}
.cta-btn:hover {
  border-color: var(--app-primary);
  color: var(--app-primary);
  transform: translateY(-1px);
}
.cta-btn.primary {
  border-color: transparent;
  background: var(--app-primary);
  color: #fff;
}
.cta-btn.primary:hover {
  background: #1d4ed8;
  color: #fff;
}
@media (max-width: 900px) {
  .tab-bar,
  .panel-grid.two-col,
  .panel-grid.spec-layout,
  .vs-grid {
    grid-template-columns: 1fr;
  }
}
</style>
