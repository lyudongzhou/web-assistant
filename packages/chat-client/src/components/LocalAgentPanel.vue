<template>
  <div class="local-panel">
    <!-- 顶部状态卡：随 监听中 / 已就绪 / 活跃 / 已暂停 自适应 -->
    <div class="local-banner" :class="`is-${localState.status}`">
      <div class="banner-top">
        <span class="pulse-dot" :class="{ spinning: localState.status === 'listening' || localState.busy }"></span>
        <div class="banner-text">
          <strong class="banner-title">{{ bannerTitle }}</strong>
          <p class="banner-desc">{{ bannerDesc }}</p>
        </div>
      </div>

      <div class="banner-actions">
        <button
          v-if="isConnected"
          class="btn danger"
          type="button"
          @click="emit('pause')"
        >
          中断本地接管
        </button>
        <button
          v-else-if="localState.status === 'paused'"
          class="btn primary"
          type="button"
          @click="emit('resume')"
        >
          恢复本地监听
        </button>
        <button
          v-if="canSwitchServer"
          class="btn ghost"
          type="button"
          @click="emit('switch-server')"
        >
          切回在线对话
        </button>
        <button
          v-if="isConnected"
          class="btn ghost"
          type="button"
          @click="emit('minimize')"
        >
          最小化
        </button>
      </div>
    </div>

    <!-- 本地 Agent 接入指南：监听中默认展开；已对接后自动折叠 -->
    <section class="section">
      <button
        class="section-head"
        type="button"
        @click="guideOpen = !guideOpen"
      >
        <span class="section-title">本地 Agent 接入指南</span>
        <span class="section-meta">{{ guideOpen ? '收起 ▴' : '展开 ▾' }}</span>
      </button>

      <div v-if="guideOpen" class="section-body">
        <div class="tabs">
          <button
            class="tab"
            :class="{ active: guideTab === 'devtools' }"
            type="button"
            @click="guideTab = 'devtools'"
          >
            免插件（推荐）
          </button>
          <button
            class="tab"
            :class="{ active: guideTab === 'profile' }"
            type="button"
            @click="guideTab = 'profile'"
          >
            复用日常登录态
          </button>
        </div>

        <div v-if="guideTab === 'devtools'" class="guide-content">
          <p class="guide-step">
            <strong>1.</strong> 在 Cursor / Claude Desktop / Claude Code 的 MCP 配置里粘贴下方 JSON（无需安装任何浏览器插件，Agent 启动时会自动拉起支持 WebMCP 的 Chrome）：
          </p>
          <div class="code-box">
            <button
              class="copy-btn"
              type="button"
              @click="copyText('devtools-json', devtoolsConfig)"
            >
              {{ copiedKey === 'devtools-json' ? '已复制 ✓' : '复制配置' }}
            </button>
            <pre><code>{{ devtoolsConfig }}</code></pre>
          </div>
          <p class="guide-step">
            <strong>2.</strong> 重载 MCP 后，直接把下面这句话发给你的本地 Agent：
          </p>
          <div class="prompt-box">
            <span class="prompt-text">{{ promptHint }}</span>
            <button
              class="copy-btn inline"
              type="button"
              @click="copyText('prompt', promptHint)"
            >
              {{ copiedKey === 'prompt' ? '已复制 ✓' : '复制' }}
            </button>
          </div>
        </div>

        <div v-else class="guide-content">
          <p class="guide-step">
            <strong>方式 A（官方 DevTools MCP 接管日常 Chrome）：</strong>
            带调试端口与 WebMCP 标志启动日常 Chrome：
          </p>
          <div class="code-box compact">
            <button
              class="copy-btn"
              type="button"
              @click="copyText('chrome-cmd', chromeLaunchCmd)"
            >
              {{ copiedKey === 'chrome-cmd' ? '已复制 ✓' : '复制命令' }}
            </button>
            <pre><code>{{ chromeLaunchCmd }}</code></pre>
          </div>
          <p class="guide-step">然后在 Agent 的 MCP 配置中使用 `--browserUrl` 连接：</p>
          <div class="code-box">
            <button
              class="copy-btn"
              type="button"
              @click="copyText('profile-json', devtoolsProfileConfig)"
            >
              {{ copiedKey === 'profile-json' ? '已复制 ✓' : '复制配置' }}
            </button>
            <pre><code>{{ devtoolsProfileConfig }}</code></pre>
          </div>
          <p class="guide-step muted">
            <strong>方式 B：</strong>也可在 Chrome 开启
            <code>chrome://flags/#enable-webmcp-testing</code>
            或安装支持标准 <code>document.modelContext</code> 的 WebMCP 扩展（如 WebMCP Bridge / MCP-B）。
          </p>
        </div>
      </div>
    </section>

    <!-- 当前已暴露的 MCP 工具清单 -->
    <section class="section">
      <button
        class="section-head"
        type="button"
        @click="toolsOpen = !toolsOpen"
      >
        <span class="section-title">当前暴露工具（{{ localState.tools.length }}）</span>
        <span class="section-meta">{{ currentTag ? `<${currentTag}>` : '全局' }} · {{ toolsOpen ? '收起 ▴' : '展开 ▾' }}</span>
      </button>

      <div v-if="toolsOpen" class="section-body tools-body">
        <div v-if="pageTools.length" class="tool-group">
          <div class="tool-group-label">当前页 &lt;{{ currentTag }}&gt;</div>
          <div
            v-for="tool in pageTools"
            :key="tool.name"
            class="tool-card"
            @click="toggleTool(tool.name)"
          >
            <div class="tool-row">
              <code class="tool-name">{{ tool.name }}</code>
              <span class="tool-arrow">{{ expandedTool === tool.name ? '▴' : '▾' }}</span>
            </div>
            <p class="tool-desc">{{ tool.description }}</p>
            <pre v-if="expandedTool === tool.name" class="tool-schema">{{ JSON.stringify(tool.inputSchema, null, 2) }}</pre>
          </div>
        </div>

        <div v-if="globalTools.length" class="tool-group">
          <div class="tool-group-label">全局与 Shell 工具</div>
          <div
            v-for="tool in globalTools"
            :key="tool.name"
            class="tool-card"
            @click="toggleTool(tool.name)"
          >
            <div class="tool-row">
              <code class="tool-name">{{ tool.name }}</code>
              <span class="tool-arrow">{{ expandedTool === tool.name ? '▴' : '▾' }}</span>
            </div>
            <p class="tool-desc">{{ tool.description }}</p>
            <pre v-if="expandedTool === tool.name" class="tool-schema">{{ JSON.stringify(tool.inputSchema, null, 2) }}</pre>
          </div>
        </div>

        <p v-if="!localState.tools.length" class="empty-tip">正在加载当前站点能力清单…</p>
      </div>
    </section>

    <!-- 实时执行监视（复用现有活动时间线） -->
    <section v-if="activities.length" class="section">
      <HostAssistantActivities
        :activities="activities"
        :default-open="isConnected"
        @clear="emit('clear-activities')"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { WcActivity } from '../types.js'
import HostAssistantActivities from './HostAssistantActivities.vue'
import {
  buildChromeDevToolsMcpConfig,
  buildLocalAgentPromptHint,
  isLocalMcpConnected,
  type LocalMcpState,
} from '../lib/localMcpState.js'

const props = defineProps<{
  localState: LocalMcpState
  currentTag: string | null
  pageTitle: string
  activities: WcActivity[]
  canSwitchServer: boolean
}>()

const emit = defineEmits<{
  (event: 'pause'): void
  (event: 'resume'): void
  (event: 'switch-server'): void
  (event: 'minimize'): void
  (event: 'clear-activities'): void
}>()

const isConnected = computed(() => isLocalMcpConnected(props.localState.status))
const guideOpen = ref(!isConnected.value)
const toolsOpen = ref(true)
const guideTab = ref<'devtools' | 'profile'>('devtools')
const expandedTool = ref<string | null>(null)
const copiedKey = ref<string | null>(null)

watch(isConnected, (connected) => {
  // 一旦检测到本地客户端对接上，自动收起接入指南，突出工具与调用状态
  guideOpen.value = !connected
})

const currentUrl = computed(() => {
  if (typeof window === 'undefined') return ''
  return window.location.href
})

const devtoolsConfig = buildChromeDevToolsMcpConfig()
const devtoolsProfileConfig = buildChromeDevToolsMcpConfig('http://127.0.0.1:9222')
const chromeLaunchCmd = 'google-chrome --remote-debugging-port=9222 --enable-features=WebMCP'
const promptHint = computed(() => buildLocalAgentPromptHint(currentUrl.value, props.currentTag))

const pageTools = computed(() => {
  const prefix = props.currentTag ? `${props.currentTag.replace(/[^A-Za-z0-9_.-]/g, '_')}__` : ''
  if (!prefix) return []
  return props.localState.tools.filter((t) => t.name.startsWith(prefix))
})

const globalTools = computed(() => {
  const pageNames = new Set(pageTools.value.map((t) => t.name))
  return props.localState.tools.filter((t) => !pageNames.has(t.name))
})

const bannerTitle = computed(() => {
  const st = props.localState
  if (st.status === 'paused') return '已暂停本地 Agent 接管'
  if (st.busy) return '本地 Agent 正在操作当前页面…'
  if (st.status === 'active') {
    return `本地 Agent 已接入（${st.registeredToolCount || st.tools.length} 个工具）`
  }
  if (st.status === 'ready') {
    return `WebMCP 已就绪（已注册 ${st.registeredToolCount || st.tools.length} 个工具）`
  }
  return '正在监听本地 Agent 接入…'
})

const bannerDesc = computed(() => {
  const st = props.localState
  if (st.status === 'paused') {
    return '已注销浏览器 WebMCP 工具并拦截外部调用，刷新当前页后仍保持暂停。'
  }
  if (st.status === 'active' || st.status === 'ready') {
    const src = st.transport === 'bridge' ? '同源 Bridge' : 'W3C WebMCP'
    const last = st.lastActivityAt ? ` · 最近调用 ${formatClock(st.lastActivityAt)}` : ' · 等待指令'
    return `通道：${src}${last}。接管期间建议最小化面板，随时可在此中断。`
  }
  return '当前浏览器未检测到 document.modelContext；请按下方指南在 Cursor / Claude 中配置，接入后会自动切换并最小化。'
})

function formatClock(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function toggleTool(name: string): void {
  expandedTool.value = expandedTool.value === name ? null : name
}

async function copyText(key: string, text: string): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    }
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = null
    }, 1800)
  } catch {
    // 剪贴板权限受限时静默忽略
  }
}
</script>

<style scoped>
.local-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12.5px;
  color: var(--wa-text, #1f2937);
}

.local-banner {
  border-radius: 10px;
  padding: 10px 12px;
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.local-banner.is-ready,
.local-banner.is-active {
  border-color: #bbf7d0;
  background: #f0fdf4;
}
.local-banner.is-paused {
  border-color: #fed7aa;
  background: #fff7ed;
}

.banner-top {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.pulse-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  margin-top: 4px;
  flex-shrink: 0;
  background: #3b82f6;
}
.local-banner.is-ready .pulse-dot,
.local-banner.is-active .pulse-dot {
  background: #16a34a;
}
.local-banner.is-paused .pulse-dot {
  background: #ea580c;
}
.pulse-dot.spinning {
  box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.55);
  animation: wa-local-pulse 1.6s infinite;
}
.local-banner.is-active .pulse-dot.spinning {
  box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.55);
}

@keyframes wa-local-pulse {
  0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.5); }
  70% { box-shadow: 0 0 0 7px rgba(59, 130, 246, 0); }
  100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
}

.banner-text {
  min-width: 0;
  flex: 1;
}
.banner-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--wa-text-strong, #111827);
}
.banner-desc {
  margin: 3px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--wa-text-secondary, #4b5563);
}

.banner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.btn {
  padding: 5px 10px;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.btn.primary {
  background: var(--wa-primary, #3b82f6);
  color: var(--wa-primary-contrast, #fff);
}
.btn.danger {
  background: #fee2e2;
  border-color: #fecaca;
  color: #b91c1c;
}
.btn.danger:hover {
  background: #fecaca;
}
.btn.ghost {
  background: #fff;
  border-color: var(--wa-border-strong, #d1d5db);
  color: var(--wa-text-strong, #374151);
}
.btn.ghost:hover {
  background: #f9fafb;
}

.section {
  border: 1px solid var(--wa-border, #e5e7eb);
  border-radius: 9px;
  background: var(--wa-panel-bg, #fff);
  overflow: hidden;
}

.section-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border: none;
  background: var(--wa-bg, #f9fafb);
  cursor: pointer;
  text-align: left;
}
.section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--wa-text-strong, #374151);
}
.section-meta {
  font-size: 11px;
  color: var(--wa-text-secondary, #6b7280);
}

.section-body {
  padding: 10px;
  border-top: 1px solid var(--wa-border-light, #f3f4f6);
}

.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
.tab {
  flex: 1;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--wa-border, #e5e7eb);
  background: #fff;
  color: var(--wa-text-secondary, #6b7280);
  font-size: 11.5px;
  cursor: pointer;
}
.tab.active {
  border-color: var(--wa-primary, #3b82f6);
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
}

.guide-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.guide-step {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--wa-text, #374151);
}
.guide-step.muted {
  color: var(--wa-text-secondary, #6b7280);
}
.guide-step code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--wa-code-bg, rgba(17, 24, 39, 0.06));
  font-size: 11px;
}

.code-box {
  position: relative;
  border-radius: 7px;
  background: #0f172a;
  color: #e2e8f0;
  padding: 8px 10px;
  overflow-x: auto;
}
.code-box pre {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.code-box.compact pre {
  padding-right: 68px;
}

.copy-btn {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 3px 7px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(30, 41, 59, 0.9);
  color: #f8fafc;
  font-size: 10.5px;
  cursor: pointer;
}
.copy-btn:hover {
  background: #334155;
}
.copy-btn.inline {
  position: static;
  flex-shrink: 0;
  background: #fff;
  color: #1f2937;
  border-color: var(--wa-border-strong, #d1d5db);
}

.prompt-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px dashed var(--wa-border-strong, #d1d5db);
  background: var(--wa-bg, #f9fafb);
}
.prompt-text {
  flex: 1;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--wa-text, #374151);
  word-break: break-all;
}

.tools-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tool-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tool-group-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--wa-text-secondary, #6b7280);
}
.tool-card {
  border: 1px solid var(--wa-border-light, #f3f4f6);
  border-radius: 7px;
  padding: 6px 8px;
  background: var(--wa-bg, #f9fafb);
  cursor: pointer;
}
.tool-card:hover {
  border-color: var(--wa-border, #e5e7eb);
}
.tool-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.tool-name {
  font-size: 11.5px;
  font-weight: 600;
  color: #1d4ed8;
}
.tool-arrow {
  font-size: 10px;
  color: var(--wa-text-muted, #9ca3af);
}
.tool-desc {
  margin: 3px 0 0;
  font-size: 11px;
  line-height: 1.4;
  color: var(--wa-text-secondary, #4b5563);
}
.tool-schema {
  margin: 6px 0 0;
  padding: 6px 8px;
  border-radius: 6px;
  background: #0f172a;
  color: #cbd5e1;
  font-size: 10.5px;
  line-height: 1.4;
  overflow-x: auto;
}

.empty-tip {
  margin: 0;
  font-size: 11.5px;
  color: var(--wa-text-muted, #9ca3af);
}
</style>
