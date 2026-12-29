<template>
  <!-- host 模式（宿主直连）**开箱即用**的助手悬浮窗：接线 + 壳 + 对话 + 状态行 + 动作时间线 + 附件 + 本地规则都在里面。
       宿主只需给 `createRuntime`（见 HostAssistantDockProps 的用法示例）。

       ⚠️ 收起时用 `v-show` 而不是 `v-if`：runtime / socket 继续存活 —— agent 仍能导航，
          会话也不会丢（`v-if` 会把面板连同 runtime 一起卸载）。 -->
  <div class="dock-root">
    <!-- 移动端全屏态半透明遮罩：点一下退回半屏（半屏态无遮罩，方便直接看/点上方业务页面） -->
    <div
      v-if="isMobile && open && mobileSheet === 'full'"
      class="mobile-backdrop"
      @click="mobileSheet = 'half'"
    ></div>

    <div
      ref="dockEl"
      class="dock"
      :class="[
        placement,
        {
          'is-sidebar': layout === 'sidebar' && !isMobile,
          'is-mobile': isMobile,
          'is-open': open,
          'is-dragging': dragging || sheetDragging,
          'sheet-half': isMobile && open && mobileSheet === 'half',
          'sheet-full': isMobile && open && mobileSheet === 'full',
        },
      ]"
      :style="dockStyle"
    >
      <section v-show="open" class="panel" :style="panelStyle">
        <!-- 移动端顶部手势拖拽条：上拉全屏 / 下滑半屏或收起 -->
        <div
          v-if="isMobile"
          class="sheet-handle-bar"
          @pointerdown="onSheetDragStart"
          @click="toggleMobileSheet"
        >
          <span class="sheet-handle-pill"></span>
        </div>

        <header
          class="head"
          :class="{ draggable: layout === 'dock' && !isMobile }"
          @pointerdown="onHeaderPointerDown"
        >
          <span class="dot" :class="headerDotClass"></span>
          <strong class="title">{{ title }}</strong>
          <span v-if="headerBadgeText && !isMobile" class="badge">{{ headerBadgeText }}</span>
          <span class="spacer"></span>
          <button
            v-if="agentProvider === 'both'"
            class="link"
            :class="{ active: isLocalView }"
            type="button"
            :title="isLocalView ? '切回在线服务端对话' : '切到本地 Agent（WebMCP）接入'"
            @click="onToggleProviderView"
          >
            {{ isLocalView ? (isMobile ? '💬' : '在线对话') : (isMobile ? '🔌' : '本地 Agent') }}
          </button>
          <button
            v-if="enableUserRules && !isLocalView"
            class="link"
            :class="{ active: rulesOpen || activeUserRulesCount > 0 }"
            type="button"
            title="管理本地个人规则 / Skill（保存在当前浏览器）"
            @click="rulesOpen = !rulesOpen"
          >
            {{ isMobile ? '📜' : '规则' }}<span v-if="activeUserRulesCount" class="rule-count">{{ activeUserRulesCount }}</span>
          </button>
          <button
            v-if="!isMobile"
            class="link"
            type="button"
            :disabled="!canGoBack"
            @click="back()"
          >
            ← 返回
          </button>
          <button
            v-if="isMobile"
            class="link icon-btn"
            type="button"
            :title="mobileSheet === 'full' ? '切回半屏（查看页面）' : '展开全屏'"
            @click="toggleMobileSheet"
          >
            {{ mobileSheet === 'full' ? '⤡' : '⤢' }}
          </button>
          <button
            v-if="!isLocalView"
            class="link"
            :class="{ 'icon-btn': isMobile }"
            type="button"
            title="开启新会话"
            @click="startNewSession()"
          >
            {{ isMobile ? '＋' : '新会话' }}
          </button>
          <button
            class="link"
            :class="{ 'icon-btn': isMobile }"
            type="button"
            title="收起助手"
            @click="open = false"
          >
            {{ isMobile ? '✕' : '收起' }}
          </button>
        </header>

        <!-- 浏览器本地个人规则 / Skill 管理面板（localStorage 持久化） -->
        <div v-if="enableUserRules && !isLocalView && rulesOpen" class="rules-drawer">
          <div class="rules-head">
            <strong>我的本地规则 / Skill</strong>
            <span class="rules-hint">仅存本机浏览器，按需注入本轮上下文</span>
            <span class="spacer"></span>
            <input
              ref="ruleFileInputEl"
              class="hidden-input"
              type="file"
              accept=".md,.txt"
              @change="onRuleFileChange"
            />
            <button class="rule-mini-btn" type="button" @click="ruleFileInputEl?.click()">
              上传 .md
            </button>
            <button
              v-if="userRules.rules.value.length"
              class="rule-mini-btn danger"
              type="button"
              @click="userRules.clearAll()"
            >
              清空全部
            </button>
          </div>

          <div class="rules-form">
            <input
              v-model="draftRuleName"
              class="rule-input"
              type="text"
              placeholder="规则名称（如：记账习惯）"
            />
            <textarea
              v-model="draftRuleContent"
              class="rule-textarea"
              rows="2"
              placeholder="输入个人规则或 Skill 说明（例如：星巴克归类为下午茶，默认用招行卡）"
            ></textarea>
            <div class="rules-form-actions">
              <button
                v-if="isMobile"
                class="rule-mini-btn"
                type="button"
                :disabled="!canGoBack"
                @click="back()"
              >
                ← 返回上页
              </button>
              <span class="spacer"></span>
              <button
                class="rule-mini-btn primary"
                type="button"
                :disabled="!draftRuleContent.trim()"
                @click="onAddRule"
              >
                保存规则
              </button>
            </div>
          </div>

          <div v-if="userRules.rules.value.length" class="rules-list">
            <div v-for="rule in userRules.rules.value" :key="rule.id" class="rule-item">
              <label class="rule-toggle">
                <input
                  type="checkbox"
                  :checked="rule.enabled"
                  @change="userRules.toggleRule(rule.id)"
                />
                <span class="rule-item-name">{{ rule.name }}</span>
              </label>
              <span class="rule-item-preview">{{ rule.content }}</span>
              <button
                class="rule-del"
                type="button"
                aria-label="删除规则"
                @click="userRules.removeRule(rule.id)"
              >
                ×
              </button>
            </div>
          </div>
          <p v-else class="rules-empty">暂无本地规则，可上传 `.md`/`.txt` 或直接输入保存。</p>
        </div>

        <slot name="focus" />

        <!-- 移动端折叠态状态摘要条：把屏幕留给对话区，点击可展开完整状态 -->
        <button
          v-if="showStatusLine && !isLocalView && isMobile"
          class="mobile-status-bar"
          type="button"
          @click="mobileStatusExpanded = !mobileStatusExpanded"
        >
          <span class="chip" :class="wsStatus">{{ WS_TEXT[wsStatus] }}</span>
          <span class="mobile-page-text">
            {{ pageTitle || currentTag || '（空态）' }} · expose {{ pageExposedKeys.length }}
          </span>
          <span class="mobile-status-arrow">{{ mobileStatusExpanded ? '▴' : '▾' }}</span>
        </button>

        <div v-if="showStatusLine && !isLocalView && (!isMobile || mobileStatusExpanded)" class="status">
          <span class="chip" :class="wsStatus">连接：{{ WS_TEXT[wsStatus] }}</span>
          <span class="chip" :class="{ hot: navigationSource === 'agent' }">
            导航：{{ navigationSource ?? '—' }}
          </span>
          <span class="chip" :class="{ hot: status === 'ready' }">runtime：{{ status }}</span>
          <span class="chip wide" :title="pageExposedKeys.join('、')">
            当前页：{{ pageTitle || currentTag || '（空态）' }} · expose {{ pageExposedKeys.length }}
          </span>
          <button
            v-if="agentProvider === 'both' && wsStatus === 'disconnected'"
            class="status-fallback-btn"
            type="button"
            @click="switchToLocalView()"
          >
            服务端离线 · 切到本地 Agent
          </button>
          <slot name="status" />
        </div>

        <p v-if="error" class="alert">{{ error.message }}</p>

        <LocalAgentPanel
          v-if="isLocalView"
          :local-state="localMcpState"
          :current-tag="currentTag"
          :page-title="pageTitle"
          :activities="activities"
          :can-switch-server="agentProvider === 'both'"
          @connect-ws="connectLocalWs"
          @disconnect-ws="disconnectLocalWs"
          @pause="onPauseLocal"
          @resume="onResumeLocal"
          @switch-server="switchToServerView"
          @minimize="open = false"
          @clear-activities="clearActivities()"
        />

        <HostAssistantChat
          v-else
          class="body"
          :messages="messages"
          :loading="loading"
          :placeholder="placeholder"
          :markdown="markdown"
          :suggestions="suggestList"
          :hello-title="helloTitle"
          :hello-hint="helloHint"
          :activities="activities"
          :show-trace="showActivities"
          :trace-default-open="activitiesDefaultOpen"
          :trace-duration-ms="traceSummary.durationMs"
          :plan="plan"
          :ask="ask"
          :mode="mode"
          :enable-attachments="enableAttachments"
          :attachment-accept="attachmentAccept"
          :on-file-process="onFileProcess"
          @send="onSend"
          @cancel="cancel"
          @approve-plan="onApprovePlan"
          @revision-open="onRevisionOpen"
          @revision-input="updatePlanDraft"
          @revision-cancel="cancelPlanRevision"
          @revise="onRevise"
          @replan="onReplan"
          @cancel-plan="cancelPlan()"
          @step-done="onStepDone"
          @answer="onAnswer"
          @dismiss-ask="dismissAsk()"
          @change-mode="onModeChange"
        />
      </section>

      <!-- 收起态：桌面端为胶囊按钮，移动端为可拖动自动吸边圆形悬浮球（避开底部 Tabbar） -->
      <button
        v-show="!open"
        class="toggle"
        :class="{
          'is-fab': isMobile,
          'is-busy': loading || localMcpState.busy,
          'is-local-connected': dockView === 'local-connected',
          'is-local-paused': dockView === 'local-paused',
        }"
        type="button"
        :aria-label="toggleLabel"
        @pointerdown="onDragStart($event, 'toggle')"
        @click="onToggleClick"
      >
        <span class="dot" :class="headerDotClass"></span>
        <span v-if="!isMobile">{{ toggleLabel }}</span>
        <span v-else class="fab-icon">{{ dockView === 'local-connected' ? 'MCP' : 'AI' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 分工：会话/状态/事件编排放这里（chat-client 的 headless 层），UI 全在子组件里。
//   HostAssistantChat       对话区（可单独复用）—— 内部按 kind 分流「结果气泡 / 过程区」
//   TraceTimeline           过程区（步骤 / 思考 / 错误 + runtime 活动合并去重，可单独复用）
//   HostAssistantActivities 纯 runtime 活动折叠条（带「清空」，可单独复用）
// 宿主想更自由：用 `useWebAssistant()`（headless）或这些子组件自己拼。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AgentMode } from '@webassistant/protocol'
import type { ChatAttachment } from '@webassistant/protocol/websocket'
import HostAssistantChat from './HostAssistantChat.vue'
import LocalAgentPanel from './LocalAgentPanel.vue'
import { useWebAssistant } from '../composables/useWebAssistant.js'
import { useUserRules } from '../composables/useUserRules.js'
import { DEFAULT_ATTACHMENT_ACCEPT } from '../lib/attachments.js'
import { DEFAULT_USER_RULES_STORAGE_KEY } from '../lib/userRulesStorage.js'
import {
  isLocalMcpConnected,
  resolveDockRuntimeView,
  type DockRuntimeView,
} from '../lib/localMcpState.js'
import type { AgentSocketState } from '../lib/agentSocket.js'
import type {
  HostAssistantDockProps,
  PageChangeInfo,
  PageEventPayload,
  RuntimeErrorInfo,
} from '../types.js'

const MOBILE_BREAKPOINT = 720
const FAB_STORAGE_KEY = 'wa:dock-fab-pos:v1'

const props = withDefaults(defineProps<HostAssistantDockProps>(), {
  services: undefined,
  wsBase: '/ws',
  title: 'WebAssistant',
  badge: '宿主直连',
  defaultOpen: true,
  openLabel: '打开助手',
  placeholder: '描述你想做什么…',
  markdown: true,
  suggestions: undefined,
  showStatusLine: true,
  showActivities: true,
  activitiesDefaultOpen: false,
  activityLimit: undefined,
  placement: 'bottom-right',
  layout: 'dock',
  debug: false,
  onRuntimeReady: undefined,
  enableAttachments: true,
  attachmentAccept: DEFAULT_ATTACHMENT_ACCEPT,
  onFileProcess: undefined,
  enableUserRules: true,
  userRulesStorageKey: DEFAULT_USER_RULES_STORAGE_KEY,
  agentProvider: 'server',
  enableWebMcp: undefined,
  enableWindowBridge: undefined,
})

const emit = defineEmits<{
  (event: 'page-change', info: PageChangeInfo): void
  (event: 'page-event', payload: PageEventPayload): void
  (event: 'error', error: RuntimeErrorInfo): void
  (event: 'open-change', open: boolean): void
}>()

const WS_TEXT: Record<AgentSocketState, string> = {
  connected: '已连接',
  connecting: '连接中…',
  disconnected: '未连接',
}

// ── 移动端视口 & 4 态抽屉状态 ──────────────────────────────────────────────
const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth <= MOBILE_BREAKPOINT : false)
/** 移动端展开档位：默认 half（半屏无遮罩，边看上方页面边对话）；上拉切 full（全屏专注） */
const mobileSheet = ref<'half' | 'full'>('half')
const mobileStatusExpanded = ref(false)
/** 软键盘弹起时的可视视口高度与底部偏移（visualViewport） */
const vvHeight = ref<number | null>(null)
const keyboardInset = ref(0)
/** 手势拖拽抽屉过程中的临时高度（px），松手后归 null 吸附到 half / full / 收起 */
const sheetDragHeightPx = ref<number | null>(null)
const sheetDragging = ref(false)

const open = ref(
  isMobile.value ? false : props.layout === 'sidebar' ? true : props.defaultOpen,
)

watch(
  () => props.layout,
  (next) => {
    if (next === 'sidebar' && !isMobile.value && dockView.value === 'server-chat') {
      open.value = true
    }
  },
)

watch(
  open,
  (val) => {
    emit('open-change', val)
    if (val && isMobile.value) {
      sheetDragHeightPx.value = null
    }
  },
  { immediate: true },
)

function toggleMobileSheet(): void {
  mobileSheet.value = mobileSheet.value === 'full' ? 'half' : 'full'
  sheetDragHeightPx.value = null
}

// ── 本地个人规则 / Skill（localStorage） ───────────────────────────────────
const userRules = useUserRules(props.userRulesStorageKey)
const rulesOpen = ref(false)
const draftRuleName = ref('')
const draftRuleContent = ref('')
const ruleFileInputEl = ref<HTMLInputElement | null>(null)
const activeUserRulesCount = computed(() => userRules.activeRules.value.length)

function onAddRule(): void {
  if (!draftRuleContent.value.trim()) return
  userRules.addRule(draftRuleName.value, draftRuleContent.value)
  draftRuleName.value = ''
  draftRuleContent.value = ''
}

async function onRuleFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    await userRules.importRuleFile(file)
  }
  input.value = ''
}

// 用错时的早报错：dock 的 runtime 必须由宿主注入。
if (typeof props.createRuntime !== 'function') {
  throw new Error(
    '[HostAssistantDock] 缺少 createRuntime —— 宿主直连的 runtime 由宿主注入：' +
      'const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })',
  )
}

const {
  messages,
  loading,
  send,
  sendWith,
  confirmPlan,
  completeStep,
  beginPlanRevision,
  updatePlanDraft,
  cancelPlanRevision,
  revisePlan,
  replan,
  cancelPlan,
  dismissAsk,
  cancel,
  startNewSession,
  wsStatus,
  error,
  activities,
  clearActivities,
  status,
  currentTag,
  pageTitle,
  canGoBack,
  back,
  pageExposedKeys,
  navigationSource,
  routes,
  traceSummary,
  mode,
  plan,
  ask,
  agentProvider,
  localMcpState,
  pauseLocalMcp,
  resumeLocalMcp,
  connectLocalWs,
  disconnectLocalWs,
} = useWebAssistant({
  wsBase: props.wsBase,
  createRuntime: props.createRuntime,
  services: props.services,
  activityLimit: props.activityLimit,
  debug: props.debug,
  agentProvider: props.agentProvider,
  enableWebMcp: props.enableWebMcp,
  enableWindowBridge: props.enableWindowBridge,
  getUserRules: () => (props.enableUserRules ? userRules.activeRules.value : []),
  onRuntimeReady: (runtime) => props.onRuntimeReady?.(runtime),
  onPageChange: (info) => emit('page-change', info),
  onPageEvent: (payload) => emit('page-event', payload),
  onError: (info) => emit('error', info),
})

// ── 四态切换：本地客户端优先、对接后自动最小化、随时可中断 ──────────────────
const preferredView = ref<'auto' | 'server' | 'local'>('auto')

const dockView = computed<DockRuntimeView>(() =>
  resolveDockRuntimeView({
    provider: agentProvider,
    localStatus: localMcpState.value.status,
    preferredView: preferredView.value,
  }),
)

const isLocalView = computed(() => dockView.value !== 'server-chat')

watch(
  () => localMcpState.value.status,
  (next, prev) => {
    if (isLocalMcpConnected(next) && !isLocalMcpConnected(prev ?? 'disabled')) {
      // 刚检测到本地客户端 MCP 对接成功：优先交由本地接管并自动最小化，让出页面空间
      preferredView.value = 'auto'
      open.value = false
    }
  },
  { immediate: true },
)

const headerDotClass = computed(() => {
  if (!isLocalView.value) return wsStatus.value
  const st = localMcpState.value.status
  if (st === 'active' || st === 'ready') return 'connected'
  if (st === 'listening') return 'listening'
  if (st === 'paused') return 'paused'
  return 'disconnected'
})

const headerBadgeText = computed(() => {
  if (dockView.value === 'local-connected') {
    return localMcpState.value.busy ? '本地执行中' : '本地 MCP'
  }
  if (dockView.value === 'local-listening') return '本地 MCP'
  if (dockView.value === 'local-paused') return '本地已暂停'
  return props.badge
})

const toggleLabel = computed(() => {
  if (dockView.value === 'local-connected') {
    const count = localMcpState.value.registeredToolCount || localMcpState.value.tools.length
    const who = localMcpState.value.clientName || '本地 Agent'
    if (localMcpState.value.busy) return `${who} 执行中…`
    if (localMcpState.value.status === 'active') return `${who} 已连接 · ${count} 工具`
    return `WebMCP 就绪 · ${count} 工具`
  }
  if (dockView.value === 'local-listening') return '连接本地 Agent'
  if (dockView.value === 'local-paused') return '本地接管已暂停'
  return props.openLabel
})

function switchToLocalView(): void {
  if (localMcpState.value.status === 'paused') {
    resumeLocalMcp()
  }
  preferredView.value = 'local'
  rulesOpen.value = false
}

function switchToServerView(): void {
  preferredView.value = 'server'
}

function onToggleProviderView(): void {
  if (isLocalView.value) switchToServerView()
  else switchToLocalView()
}

function onPauseLocal(): void {
  pauseLocalMcp()
  if (agentProvider === 'both') {
    // 双模式中断本地接管后自动切回服务端在线对话，保持可用
    preferredView.value = 'auto'
  }
}

function onResumeLocal(): void {
  resumeLocalMcp()
  if (agentProvider === 'both') {
    preferredView.value = 'local'
  }
}

const suggestList = computed<string[]>(() => {
  if (props.suggestions) return props.suggestions
  return routes.value.slice(0, 3).map((route) => `打开「${route.title ?? route.tag}」`)
})

// ── 回合边界（模式 / 计划 / 提问 / 附件 / 本地规则）的接线 ──────────────────
const selectedMode = ref<AgentMode>('auto')

watch(
  () => mode.value?.requested,
  (requested) => {
    if (requested) selectedMode.value = requested
  },
)

/** 发送时带上模式选择、附件与已启用的本地个人规则 */
function onSend(text: string, attachments?: ChatAttachment[]): void {
  const current = mode.value?.requested ?? 'auto'
  const activeRules = props.enableUserRules ? userRules.activeRules.value : []
  const needOptions =
    selectedMode.value !== current || Boolean(attachments?.length) || activeRules.length > 0
  if (needOptions) {
    sendWith(text, {
      ...(selectedMode.value !== current ? { mode: selectedMode.value } : {}),
      ...(attachments?.length ? { attachments } : {}),
      ...(activeRules.length ? { userRules: activeRules } : {}),
    })
  } else {
    send(text)
  }
}

function onModeChange(next: AgentMode): void {
  selectedMode.value = next
}

function onApprovePlan(card: Parameters<typeof confirmPlan>[0]): void {
  confirmPlan(card)
}

function onRevisionOpen(): void {
  const card = plan.value
  if (card) beginPlanRevision(card.message.planId)
}

function onRevise(): void {
  const card = plan.value
  if (!card) return
  revisePlan(card.draft ?? '', card)
}

function onReplan(): void {
  replan()
}

function onStepDone(stepId: string): void {
  completeStep(plan.value ?? undefined, stepId)
}

function onAnswer(text: string, questionId: string): void {
  const activeRules = props.enableUserRules ? userRules.activeRules.value : []
  sendWith(text, {
    questionId,
    ...(activeRules.length ? { userRules: activeRules } : {}),
  })
}

function openPanel(): void {
  open.value = true
}

function sendPrompt(text: string): void {
  const trimmed = text.trim()
  if (!trimmed) return
  open.value = true
  onSend(trimmed)
}

// ── 桌面端浮窗拖拽 + 移动端贴边吸边悬浮球 ──────────────────────────────────
const dockEl = ref<HTMLElement | null>(null)
const dragPos = ref<{ x: number; y: number } | null>(null)
const fabPos = ref<{ side: 'left' | 'right'; y: number } | null>(loadFabPos())
const dragging = ref(false)
let suppressNextToggleClick = false

function loadFabPos(): { side: 'left' | 'right'; y: number } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(FAB_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      (parsed.side === 'left' || parsed.side === 'right') &&
      typeof parsed.y === 'number'
    ) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

function saveFabPos(pos: { side: 'left' | 'right'; y: number }): void {
  try {
    window.localStorage?.setItem(FAB_STORAGE_KEY, JSON.stringify(pos))
  } catch {
    // ignore
  }
}

const dockStyle = computed((): Record<string, string> => {
  if (isMobile.value) {
    if (open.value) {
      return {
        left: '0px',
        right: '0px',
        top: 'auto',
        bottom: `${keyboardInset.value}px`,
      }
    }
    // 移动端收起态悬浮球：优先使用拖拽吸边位置
    if (dragPos.value && dragging.value) {
      return {
        left: `${dragPos.value.x}px`,
        top: `${dragPos.value.y}px`,
        right: 'auto',
        bottom: 'auto',
      }
    }
    if (fabPos.value) {
      const clampedY = Math.min(
        Math.max(56, fabPos.value.y),
        Math.max(56, (typeof window !== 'undefined' ? window.innerHeight : 700) - 96),
      )
      return {
        top: `${clampedY}px`,
        bottom: 'auto',
        ...(fabPos.value.side === 'left'
          ? { left: '12px', right: 'auto' }
          : { right: '12px', left: 'auto' }),
      }
    }
    return {}
  }

  if (props.layout === 'sidebar' && open.value) return {}
  if (!dragPos.value) return {}
  return {
    left: `${dragPos.value.x}px`,
    top: `${dragPos.value.y}px`,
    right: 'auto',
    bottom: 'auto',
  }
})

const panelStyle = computed((): Record<string, string> => {
  if (!isMobile.value || !open.value) return {}
  const vh = vvHeight.value ?? (typeof window !== 'undefined' ? window.innerHeight : 700)
  if (sheetDragHeightPx.value != null) {
    const h = Math.round(Math.min(vh * 0.94, Math.max(140, sheetDragHeightPx.value)))
    return { height: `${h}px`, maxHeight: `${Math.round(vh * 0.94)}px` }
  }
  const ratio = mobileSheet.value === 'full' ? 0.9 : 0.52
  // 软键盘弹起导致可用高度很小时，至少保证抽屉能占到可视区 82% 避免输入框挤没
  const targetRatio = keyboardInset.value > 80 ? Math.max(ratio, 0.82) : ratio
  const h = Math.round(vh * targetRatio)
  return { height: `${h}px`, maxHeight: `${Math.round(vh * 0.94)}px` }
})

function clampDockPos(x: number, y: number): { x: number; y: number } {
  const el = dockEl.value
  const w = el?.offsetWidth ?? (isMobile.value ? 48 : 360)
  const h = el?.offsetHeight ?? 48
  const pad = 12
  const maxX = Math.max(pad, window.innerWidth - w - pad)
  const maxY = Math.max(pad, window.innerHeight - h - pad)
  return {
    x: Math.min(Math.max(pad, Math.round(x)), maxX),
    y: Math.min(Math.max(pad, Math.round(y)), maxY),
  }
}

function syncViewport(): void {
  if (typeof window === 'undefined') return
  isMobile.value = window.innerWidth <= MOBILE_BREAKPOINT
  const vv = window.visualViewport
  if (vv) {
    vvHeight.value = vv.height
    const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
    keyboardInset.value = inset > 40 ? Math.round(inset) : 0
  } else {
    vvHeight.value = window.innerHeight
    keyboardInset.value = 0
  }
  if (!isMobile.value && dragPos.value) {
    void nextTick(() => {
      if (dragPos.value) dragPos.value = clampDockPos(dragPos.value.x, dragPos.value.y)
    })
  }
}

watch(open, () => {
  if (!isMobile.value && dragPos.value) {
    void nextTick(() => {
      if (dragPos.value) dragPos.value = clampDockPos(dragPos.value.x, dragPos.value.y)
    })
  }
})

function onHeaderPointerDown(event: PointerEvent): void {
  if (isMobile.value) {
    const target = event.target as HTMLElement | null
    if (target?.closest('button, a, input, select')) return
    onSheetDragStart(event)
    return
  }
  onDragStart(event, 'panel')
}

/** 移动端抽屉垂直手势拖拽（上拉全屏 / 下滑半屏或收起） */
function onSheetDragStart(event: PointerEvent): void {
  if (!isMobile.value || !open.value) return
  const startY = event.clientY
  const panelEl = dockEl.value?.querySelector('.panel') as HTMLElement | null
  const startH = panelEl?.getBoundingClientRect().height ?? window.innerHeight * 0.52
  const vh = vvHeight.value ?? window.innerHeight
  let moved = false

  const onMove = (ev: PointerEvent) => {
    const dy = ev.clientY - startY
    if (!moved && Math.abs(dy) < 6) return
    moved = true
    sheetDragging.value = true
    sheetDragHeightPx.value = startH - dy
  }

  const onUp = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    sheetDragging.value = false
    if (!moved) return
    const finalH = startH - (ev.clientY - startY)
    sheetDragHeightPx.value = null
    if (finalH < vh * 0.28) {
      open.value = false
    } else if (finalH > vh * 0.68) {
      mobileSheet.value = 'full'
    } else {
      mobileSheet.value = 'half'
    }
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function onDragStart(event: PointerEvent, source: 'panel' | 'toggle'): void {
  if (event.button !== 0 && event.pointerType === 'mouse') return
  if (isMobile.value && source === 'panel') return
  if (!isMobile.value && props.layout === 'sidebar' && open.value) return
  const target = event.target as HTMLElement | null
  if (source === 'panel' && target?.closest('button, a, input, select')) return
  const el = dockEl.value
  if (!el) return

  const rect = el.getBoundingClientRect()
  const startX = event.clientX
  const startY = event.clientY
  const originLeft = rect.left
  const originTop = rect.top
  let moved = false

  const onMove = (ev: PointerEvent) => {
    const dx = ev.clientX - startX
    const dy = ev.clientY - startY
    if (!moved && Math.hypot(dx, dy) < 5) return
    moved = true
    dragging.value = true
    dragPos.value = clampDockPos(originLeft + dx, originTop + dy)
  }

  const onUp = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    dragging.value = false
    if (moved && source === 'toggle') {
      suppressNextToggleClick = true
      // 移动端悬浮球松手后自动吸附到左/右边缘并持久化
      if (isMobile.value && dragPos.value) {
        const side: 'left' | 'right' =
          dragPos.value.x + 24 < window.innerWidth / 2 ? 'left' : 'right'
        const snapped = { side, y: dragPos.value.y }
        fabPos.value = snapped
        saveFabPos(snapped)
        dragPos.value = null
      }
    }
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function onToggleClick(): void {
  if (suppressNextToggleClick) {
    suppressNextToggleClick = false
    return
  }
  open.value = true
}

onMounted(() => {
  syncViewport()
  window.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('scroll', syncViewport)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('scroll', syncViewport)
})

defineExpose({ openPanel, sendPrompt })
</script>

<style scoped>
.dock-root {
  display: contents;
}
.mobile-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9998;
  background: rgba(15, 23, 42, 0.36);
  backdrop-filter: blur(2px);
  animation: wa-fade-in 0.18s ease;
}
@keyframes wa-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.dock {
  position: fixed;
  bottom: 22px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-family: var(--app-font-sans, 'Inter', system-ui, -apple-system, 'PingFang SC', sans-serif);
  font-size: 12px;
}
.dock.is-dragging {
  user-select: none;
}
.dock.bottom-right {
  right: 22px;
  align-items: flex-end;
}
.dock.bottom-left {
  left: 22px;
  align-items: flex-start;
}
.dock.is-sidebar.is-open {
  top: 0;
  right: 0;
  bottom: 0;
  left: auto;
  gap: 0;
  align-items: stretch;
}
.dock.is-sidebar.is-open .panel {
  width: var(--wa-sidebar-width, 400px);
  height: 100vh;
  max-height: 100vh;
  border-radius: 0;
  border: 0;
  border-left: 1px solid var(--wa-border, rgba(15, 23, 42, 0.1));
  background: var(--wa-panel-bg, rgba(255, 255, 255, 0.96));
  box-shadow: -12px 0 36px -20px rgba(15, 23, 42, 0.16);
  animation: wa-sidebar-in 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes wa-sidebar-in {
  from {
    opacity: 0;
    transform: translateX(16px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
.dock * {
  box-sizing: border-box;
}
.panel {
  display: flex;
  flex-direction: column;
  width: var(--wa-dock-width, min(432px, calc(100vw - 36px)));
  height: var(--wa-dock-height, min(660px, calc(100vh - 104px)));
  overflow: hidden;
  border: 1px solid var(--wa-border, rgba(15, 23, 42, 0.1));
  border-radius: var(--wa-radius-lg, 18px);
  background: var(--wa-panel-bg, rgba(255, 255, 255, 0.94));
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  box-shadow:
    0 24px 64px -16px rgba(15, 23, 42, 0.22),
    0 4px 16px -4px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.7);
  animation: wa-dock-in 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes wa-dock-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
.sheet-handle-bar {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 8px 0 4px;
  cursor: ns-resize;
  touch-action: none;
  background: var(--wa-head-bg, rgba(248, 250, 252, 0.72));
}
.sheet-handle-pill {
  width: 38px;
  height: 4px;
  border-radius: 999px;
  background: rgba(100, 116, 139, 0.35);
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--wa-border-light, rgba(15, 23, 42, 0.06));
  background: var(--wa-head-bg, rgba(248, 250, 252, 0.72));
}
.head.draggable {
  cursor: grab;
  touch-action: none;
}
.dock.is-dragging .head.draggable {
  cursor: grabbing;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--wa-text-muted, #94a3b8);
  transition: background 0.2s ease, box-shadow 0.2s ease;
}
.dot.connected {
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18);
}
.toggle .dot {
  background: #38bdf8;
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.22);
}
.dot.connecting {
  background: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.2);
}
.dot.listening {
  background: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.22);
}
.dot.paused {
  background: #ea580c;
  box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.2);
}
.status-fallback-btn {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}
.status-fallback-btn:hover {
  background: #dbeafe;
}
.title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--wa-text-strong, #0f172a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--wa-primary, #2563eb) 10%, transparent);
  color: var(--wa-primary, #2563eb);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}
.spacer {
  flex: 1;
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--wa-text-secondary, #475569);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}
.link.active {
  color: var(--wa-primary, #2563eb);
  background: color-mix(in srgb, var(--wa-primary, #2563eb) 10%, transparent);
}
.link.icon-btn {
  min-width: 32px;
  min-height: 32px;
  justify-content: center;
  padding: 4px 6px;
  font-size: 14px;
}
.link:hover:not(:disabled) {
  background: rgba(15, 23, 42, 0.06);
  color: var(--wa-text-strong, #0f172a);
}
.link:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.rule-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--wa-primary, #2563eb);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
}
/* ── 本地规则 / Skill 抽屉 ──────────────────────────────────────────────── */
.rules-drawer {
  padding: 10px 12px;
  border-bottom: 1px solid var(--wa-border, rgba(15, 23, 42, 0.08));
  background: rgba(248, 250, 252, 0.92);
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
}
.rules-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.rules-head strong {
  font-size: 12px;
  color: var(--wa-text-strong, #0f172a);
}
.rules-hint {
  font-size: 11px;
  color: var(--wa-text-muted, #64748b);
}
.hidden-input {
  display: none;
}
.rule-mini-btn {
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  padding: 3px 8px;
  border: 1px solid var(--wa-border-strong, rgba(15, 23, 42, 0.14));
  border-radius: 6px;
  background: #fff;
  color: var(--wa-text, #1e293b);
  cursor: pointer;
}
.rule-mini-btn.primary {
  border-color: transparent;
  background: var(--wa-primary, #2563eb);
  color: #fff;
}
.rule-mini-btn.danger {
  color: #b91c1c;
  border-color: rgba(220, 38, 38, 0.25);
}
.rule-mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.rules-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rule-input,
.rule-textarea {
  width: 100%;
  padding: 6px 9px;
  border: 1px solid var(--wa-border-strong, rgba(15, 23, 42, 0.14));
  border-radius: 8px;
  background: #fff;
  color: var(--wa-text, #0f172a);
  font: inherit;
  font-size: 12px;
  outline: none;
  resize: none;
}
.rules-form-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.rules-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.rule-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border: 1px solid var(--wa-border, rgba(15, 23, 42, 0.08));
  border-radius: 8px;
  background: #fff;
}
.rule-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  cursor: pointer;
}
.rule-item-name {
  font-weight: 600;
  color: var(--wa-text-strong, #0f172a);
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rule-item-preview {
  flex: 1;
  min-width: 0;
  color: var(--wa-text-muted, #64748b);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rule-del {
  border: 0;
  background: transparent;
  color: var(--wa-text-muted, #94a3b8);
  font-size: 15px;
  cursor: pointer;
  padding: 0 3px;
}
.rule-del:hover {
  color: #dc2626;
}
.rules-empty {
  margin: 0;
  font-size: 11px;
  color: var(--wa-text-muted, #64748b);
}
/* ── 移动端折叠状态条 ───────────────────────────────────────────────────── */
.mobile-status-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 12px;
  border: 0;
  border-bottom: 1px solid var(--wa-border-light, rgba(15, 23, 42, 0.06));
  background: rgba(248, 250, 252, 0.65);
  color: var(--wa-text-secondary, #475569);
  font: inherit;
  font-size: 11px;
  text-align: left;
  cursor: pointer;
}
.mobile-page-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mobile-status-arrow {
  color: var(--wa-text-muted, #94a3b8);
}
.status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding: 7px 14px;
  border-bottom: 1px solid var(--wa-border-light, rgba(15, 23, 42, 0.06));
  background: rgba(248, 250, 252, 0.45);
}
.chip {
  padding: 2px 8px;
  border: 1px solid var(--wa-border, rgba(15, 23, 42, 0.08));
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  color: var(--wa-text-secondary, #64748b);
  font-size: 11px;
  white-space: nowrap;
}
.chip.hot {
  border-color: color-mix(in srgb, var(--wa-primary, #2563eb) 35%, transparent);
  background: color-mix(in srgb, var(--wa-primary, #2563eb) 8%, #fff);
  color: var(--wa-primary, #2563eb);
  font-weight: 600;
}
.chip.connecting {
  color: #b45309;
}
.chip.wide {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.alert {
  margin: 0;
  padding: 8px 14px;
  border-bottom: 1px solid var(--wa-error-border, #fecaca);
  background: var(--wa-error-bg, #fef2f2);
  color: var(--wa-error-text, #b91c1c);
  font-size: 12px;
  line-height: 1.6;
  word-break: break-word;
}
.body {
  flex: 1;
  min-height: 0;
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 11px 18px;
  border: 1px solid var(--wa-toggle-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
  background: var(--wa-toggle-bg, rgba(15, 23, 42, 0.9));
  backdrop-filter: blur(16px);
  color: var(--wa-toggle-text, #f8fafc);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
  cursor: pointer;
  touch-action: none;
  box-shadow:
    0 12px 32px -6px rgba(15, 23, 42, 0.32),
    0 2px 6px rgba(15, 23, 42, 0.12);
  transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.22s ease, background 0.18s ease;
}
.toggle:hover {
  transform: translateY(-2px);
  background: #0f172a;
  box-shadow:
    0 18px 38px -8px rgba(15, 23, 42, 0.4),
    0 4px 10px rgba(15, 23, 42, 0.16);
}
/* 移动端 48x48 贴边悬浮球 */
.toggle.is-fab {
  width: 48px;
  height: 48px;
  padding: 0;
  justify-content: center;
  gap: 0;
  position: relative;
  border-radius: 50%;
  box-shadow:
    0 10px 26px -4px rgba(15, 23, 42, 0.42),
    0 2px 8px rgba(15, 23, 42, 0.18);
}
.toggle.is-fab .dot {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 7px;
  height: 7px;
}
.toggle.is-fab.is-busy {
  box-shadow:
    0 0 0 4px color-mix(in srgb, var(--wa-primary, #38bdf8) 38%, transparent),
    0 10px 26px -4px rgba(15, 23, 42, 0.42);
}
.fab-icon {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
@media (max-width: 720px) {
  .dock.bottom-right {
    right: 12px;
    bottom: var(--wa-mobile-bottom-offset, calc(74px + env(safe-area-inset-bottom, 0px)));
    align-items: flex-end;
  }
  .dock.bottom-left {
    left: 12px;
    bottom: var(--wa-mobile-bottom-offset, calc(74px + env(safe-area-inset-bottom, 0px)));
    align-items: flex-start;
  }
  .dock.is-mobile.is-open {
    gap: 0;
    align-items: stretch;
  }
  .dock.is-mobile.is-open .panel {
    width: 100vw;
    max-width: 100vw;
    border-radius: 20px 20px 0 0;
    border: 0;
    border-top: 1px solid var(--wa-border, rgba(15, 23, 42, 0.14));
    box-shadow: 0 -16px 40px -10px rgba(15, 23, 42, 0.24);
    transition: height 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .dock.is-mobile.is-dragging .panel {
    transition: none;
  }
  .dock.is-mobile .head {
    padding: 4px 10px 8px;
    gap: 6px;
  }
  .rule-input,
  .rule-textarea {
    font-size: 16px;
  }
}
</style>
