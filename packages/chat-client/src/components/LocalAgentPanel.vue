<template>
  <div class="local-panel">
    <!-- 顶部状态卡：随 未连接 / 连接中 / 已接入 / 已暂停 自适应 -->
    <div class="local-banner" :class="`is-${localState.status}`">
      <div class="banner-top">
        <span
          class="pulse-dot"
          :class="{ spinning: localState.wsStatus === 'connecting' || localState.busy }"
        ></span>
        <div class="banner-text">
          <strong class="banner-title">{{ bannerTitle }}</strong>
          <p class="banner-desc">{{ bannerDesc }}</p>
        </div>
      </div>

      <p v-if="localState.error" class="banner-error">{{ localState.error }}</p>

      <div class="banner-actions">
        <button
          v-if="localState.wsStatus !== 'connected' && localState.status !== 'paused'"
          class="btn primary"
          type="button"
          :disabled="localState.wsStatus === 'connecting'"
          @click="onConnectWs"
        >
          {{ localState.wsStatus === 'connecting' ? '连接中…' : '连接本地 Agent' }}
        </button>
        <button
          v-if="localState.wsStatus === 'connected'"
          class="btn danger"
          type="button"
          @click="emit('disconnect-ws')"
        >
          断开连接
        </button>
        <button
          v-else-if="isConnected"
          class="btn danger"
          type="button"
          @click="emit('pause')"
        >
          断开连接
        </button>
        <button
          v-else-if="localState.status === 'paused'"
          class="btn primary"
          type="button"
          @click="emit('resume')"
        >
          恢复接入
        </button>
        <button
          v-if="canSwitchServer"
          class="btn ghost"
          type="button"
          @click="emit('switch-server')"
        >
          在线对话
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

      <div v-if="localState.wsStatus !== 'connected'" class="ws-adv-wrap">
        <button
          class="ws-adv-toggle"
          type="button"
          @click="wsAdvOpen = !wsAdvOpen"
        >
          {{ wsAdvOpen ? '收起高级设置 ▴' : '高级设置（地址 / Token）▾' }}
        </button>
        <div v-if="wsAdvOpen" class="ws-adv-form">
          <label class="ws-field">
            <span>连接地址</span>
            <input
              v-model="wsUrlDraft"
              type="text"
              placeholder="ws://127.0.0.1:19527"
            />
          </label>
          <label class="ws-field">
            <span>配对 Token（可选）</span>
            <input
              v-model="wsTokenDraft"
              type="password"
              placeholder="仅开启 --token 时填写"
            />
          </label>
        </div>
      </div>
    </div>

    <!-- 本地 Agent 接入指南：未连接时默认展开；连接后自动折叠 -->
    <section class="section">
      <button
        class="section-head"
        type="button"
        @click="guideOpen = !guideOpen"
      >
        <span class="section-title">接入方式</span>
        <span class="section-meta">{{ guideOpen ? '收起 ▴' : '展开 ▾' }}</span>
      </button>

      <div v-if="guideOpen" class="section-body">
        <div class="tabs">
          <button
            class="tab"
            :class="{ active: guideTab === 'ws' }"
            type="button"
            @click="guideTab = 'ws'"
          >
            MCP
          </button>
          <button
            class="tab"
            :class="{ active: guideTab === 'cli' }"
            type="button"
            @click="guideTab = 'cli'"
          >
            CLI
          </button>
          <button
            class="tab"
            :class="{ active: guideTab === 'devtools' }"
            type="button"
            @click="guideTab = 'devtools'"
          >
            WebMCP
          </button>
        </div>

        <div v-if="guideTab === 'ws'" class="guide-content">
          <p class="guide-step">
            <strong>1.</strong> 在 Cursor、Claude Desktop 或 Claude Code 的 MCP 配置中添加：
          </p>
          <div class="code-box">
            <button
              class="copy-btn"
              type="button"
              @click="copyText('ws-json', wsMcpConfig)"
            >
              {{ copiedKey === 'ws-json' ? '已复制 ✓' : '复制配置' }}
            </button>
            <pre><code>{{ wsMcpConfig }}</code></pre>
          </div>
          <p class="guide-step">
            <strong>2.</strong> 重载 MCP 后，让 Agent 开启页面监听，再点击上方 <strong>「连接本地 Agent」</strong> 即可开始对话：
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

        <div v-else-if="guideTab === 'cli'" class="guide-content">
          <p class="guide-step">
            <strong>1.</strong> 安装命令行工具并开启监听：
          </p>
          <div class="code-box">
            <button
              class="copy-btn"
              type="button"
              @click="copyText('cli-install', cliInstallCmd)"
            >
              {{ copiedKey === 'cli-install' ? '已复制 ✓' : '复制命令' }}
            </button>
            <pre><code>{{ cliInstallCmd }}</code></pre>
          </div>
          <p class="guide-step">
            <strong>2.</strong> 点击上方 <strong>「连接本地 Agent」</strong>，之后即可通过 <code>wa rules</code>、<code>wa nav</code>、<code>wa call</code>、<code>wa stop</code> 操作当前页面。
          </p>
        </div>

        <div v-else class="guide-content">
          <p class="guide-step">
            如果浏览器已开启 W3C WebMCP（<code>document.modelContext</code>），也可以通过 <code>chrome-devtools-mcp</code> 接入：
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
          <p class="guide-step muted">
            也可使用 <code>--browserUrl=http://127.0.0.1:9222</code> 连接已打开的 Chrome。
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
              <div class="tool-head-left">
                <code class="tool-name">{{ tool.name }}</code>
                <span
                  v-for="badge in toolDisplay(tool).badges"
                  :key="badge.key"
                  class="policy-badge"
                  :class="`policy-${badge.tone}`"
                >
                  {{ badge.label }}
                </span>
              </div>
              <span class="tool-arrow">{{ expandedTool === tool.name ? '▴' : '▾' }}</span>
            </div>
            <p class="tool-desc">{{ toolDisplay(tool).description }}</p>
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
              <div class="tool-head-left">
                <code class="tool-name">{{ tool.name }}</code>
                <span
                  v-for="badge in toolDisplay(tool).badges"
                  :key="badge.key"
                  class="policy-badge"
                  :class="`policy-${badge.tone}`"
                >
                  {{ badge.label }}
                </span>
              </div>
              <span class="tool-arrow">{{ expandedTool === tool.name ? '▴' : '▾' }}</span>
            </div>
            <p class="tool-desc">{{ toolDisplay(tool).description }}</p>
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
  buildWebAssistantMcpConfig,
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
  (event: 'connect-ws', payload?: { url?: string; token?: string }): void
  (event: 'disconnect-ws'): void
  (event: 'pause'): void
  (event: 'resume'): void
  (event: 'switch-server'): void
  (event: 'minimize'): void
  (event: 'clear-activities'): void
}>()

const isConnected = computed(() => isLocalMcpConnected(props.localState.status))
const guideOpen = ref(!isConnected.value)
const toolsOpen = ref(true)
const guideTab = ref<'ws' | 'cli' | 'devtools'>('ws')
const cliInstallCmd = 'npm i -g @webassistant/mcp-server\nwa listen'
const expandedTool = ref<string | null>(null)
const copiedKey = ref<string | null>(null)
const wsAdvOpen = ref(false)
const wsUrlDraft = ref(props.localState.wsUrl || 'ws://127.0.0.1:19527')
const wsTokenDraft = ref('')

watch(
  () => props.localState.wsUrl,
  (url) => {
    if (url && !wsAdvOpen.value) wsUrlDraft.value = url
  },
)

watch(isConnected, (connected) => {
  // 一旦检测到本地客户端对接上，自动收起接入指南，突出工具与调用状态
  guideOpen.value = !connected
})

const currentUrl = computed(() => {
  if (typeof window === 'undefined') return ''
  return window.location.href
})

const wsMcpConfig = computed(() => {
  let port: number | undefined
  try {
    const parsed = new URL(wsUrlDraft.value)
    if (parsed.port) port = Number(parsed.port)
  } catch {
    // ignore malformed draft url
  }
  return buildWebAssistantMcpConfig({
    port,
    token: wsTokenDraft.value || undefined,
  })
})
const devtoolsConfig = buildChromeDevToolsMcpConfig()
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

const BUILTIN_POLICY_BADGES: Record<string, { label: string; tone: 'read' | 'auto' | 'confirm' }> = {
  read: { label: '只读', tone: 'read' },
  auto: { label: '自动', tone: 'auto' },
  confirm: { label: '需确认', tone: 'confirm' },
}

function toolDisplay(tool: { description?: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }) {
  const rawDesc = (tool.description || '').trim()
  const match = rawDesc.match(/^\[([A-Za-z0-9_,-]+)\]\s*(.*)$/)
  const badges: Array<{ key: string; label: string; tone: 'read' | 'auto' | 'confirm' | 'custom' }> = []
  let description = rawDesc
  if (match) {
    description = match[2] || rawDesc
    for (const token of match[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      const preset = BUILTIN_POLICY_BADGES[token]
      const customDef = props.localState.policies?.[token]
      badges.push(
        preset
          ? { key: token, label: customDef?.label || preset.label, tone: preset.tone }
          : { key: token, label: customDef?.label || token, tone: 'custom' },
      )
    }
  } else if (tool.annotations?.readOnlyHint) {
    badges.push({ key: 'read', label: '只读', tone: 'read' })
  } else if (tool.annotations?.destructiveHint) {
    badges.push({ key: 'confirm', label: '需确认', tone: 'confirm' })
  }
  return { badges, description }
}

const bannerTitle = computed(() => {
  const st = props.localState
  if (st.status === 'paused') return '已暂停本地接入'
  if (st.busy) return `${st.clientName || '本地 Agent'} 执行中…`
  if (st.wsStatus === 'connecting') return '正在连接本地 Agent…'
  if (st.wsStatus === 'connected') {
    const who = st.clientName || '本地 Agent'
    return `${who} 已连接 · ${st.registeredToolCount || st.tools.length} 个工具`
  }
  if (st.status === 'active') {
    return `本地 Agent 已连接 · ${st.registeredToolCount || st.tools.length} 个工具`
  }
  if (st.status === 'ready') {
    return `WebMCP 就绪 · ${st.registeredToolCount || st.tools.length} 个工具`
  }
  return '本地 Agent 未连接'
})

const bannerDesc = computed(() => {
  const st = props.localState
  if (st.status === 'paused') {
    return '已断开本地连接，可随时点击恢复。'
  }
  if (st.wsStatus === 'connected') {
    const hb =
      st.latencyMs != null
        ? `心跳正常（${st.latencyMs}ms）`
        : st.lastHeartbeatAt
          ? `心跳正常（${formatClock(st.lastHeartbeatAt)}）`
          : '心跳检测中'
    const last = st.lastActivityAt ? ` · 最近调用 ${formatClock(st.lastActivityAt)}` : ''
    return `${hb}${last}`
  }
  if (st.status === 'active' || st.status === 'ready') {
    const src = st.transport === 'bridge' ? '同源 Bridge' : 'WebMCP'
    const last = st.lastActivityAt ? ` · 最近调用 ${formatClock(st.lastActivityAt)}` : ''
    return `${src} 已就绪${last}`
  }
  return '先在本地 Agent 开启监听，再点击下方按钮连接当前页面。'
})

function onConnectWs(): void {
  emit('connect-ws', {
    url: wsUrlDraft.value.trim() || undefined,
    token: wsTokenDraft.value.trim() || undefined,
  })
}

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
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12.5px;
  color: var(--wa-text, #1f2937);
}

.local-panel > * {
  flex-shrink: 0;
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
.tool-head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}
.policy-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}
.policy-read {
  background: rgba(100, 116, 139, 0.12);
  color: #475569;
}
.policy-auto {
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
}
.policy-confirm {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}
.policy-custom {
  background: rgba(99, 102, 241, 0.14);
  color: #4338ca;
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

.banner-error {
  margin: 0;
  padding: 6px 8px;
  border-radius: 7px;
  font-size: 11.5px;
  line-height: 1.45;
  color: #b91c1c;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.25);
}

.ws-adv-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ws-adv-toggle {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 11px;
  color: var(--wa-text-secondary, #6b7280);
  cursor: pointer;
}
.ws-adv-toggle:hover {
  color: var(--wa-text, #1f2937);
}

.ws-adv-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(15, 23, 42, 0.08);
}

.ws-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: var(--wa-text-secondary, #4b5563);
}
.ws-field input {
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: #fff;
  color: var(--wa-text, #111827);
}
</style>
