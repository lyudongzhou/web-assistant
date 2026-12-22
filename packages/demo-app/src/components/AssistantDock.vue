<template>
  <HostAssistantDock
    ref="dockRef"
    :create-runtime="createRuntime"
    :services="services"
    :ws-base="wsBase"
    agent-provider="both"
    :default-open="false"
    :layout="dockLayout"
    open-label="AI 助手"
    title="WebAssistant"
    badge=""
    :placeholder="
      upgradeMode === 'gentle'
        ? '直接说你想查什么，或帮我打开某个新建/编辑弹窗…'
        : '告诉助手你想做什么（默认作用于上方选中的焦点）…'
    "
    :suggestions="activeSuggestions"
    :hello-title="upgradeMode === 'gentle' ? '老项目零侵入 AI 副驾驶' : '右侧固定 AI 工作台'"
    :hello-hint="
      upgradeMode === 'gentle'
        ? '保留原有左菜单与页面自带的弹窗，跨页说一句话即可自动跳转并弹开原生弹窗预填。'
        : '点击屏幕上的任意浮窗或上方焦点栏，即可随时切换对话目标。'
    "
    :show-status-line="false"
    debug
    :on-runtime-ready="onRuntimeReady"
    @open-change="onOpenChange"
  >
    <template #focus>
      <div v-if="upgradeMode === 'disruptive'" class="focus-strip" aria-label="当前对话注意力焦点">
        <span class="focus-dot" :class="{ active: focusId !== 'global' }"></span>
        <span class="focus-k">对话焦点</span>
        <select
          class="focus-select"
          :value="focusId"
          aria-label="切换对话焦点目标"
          @change="onSelectFocus"
        >
          <option value="global">全局（自动判断）</option>
          <option value="stage">主舞台 · {{ currentStageTitle }}</option>
          <option v-for="ov in overlays" :key="ov.instanceId" :value="ov.instanceId">
            浮层 · {{ ov.title }} ({{ ov.instanceId }})
          </option>
        </select>
        <span v-if="overlays.length" class="focus-count">{{ overlays.length }} 浮层</span>
        <button
          v-if="focusId !== 'global'"
          type="button"
          class="focus-clear"
          title="切回全局自动判断"
          @click="setFocus('global')"
        >
          ×
        </button>
      </div>
    </template>
  </HostAssistantDock>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
import { HostAssistantDock } from '@webassistant/chat-client'
import type { Runtime } from '@webassistant/wc-runtime-vue/host'
import { useAuthStore } from '../stores/authStore'
import { useAppStore } from '../stores/appStore'
import { assistantSidebarPinned, upgradeMode } from '../stores/uiMode'
import { hostServices } from '../utils/hostServices'
import { wsBase } from '../utils/wsBase'
import { attachRuntimeToStoreBridge } from '../utils/hostStoreBridge'
import { registerAssistantTrigger } from '../utils/assistantTrigger'
import {
  closeOverlay,
  currentStageTitle,
  focusId,
  listOverlays,
  openOverlay,
  overlays,
  setFocus,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import { openThemeCustomizer, setTheme, type ThemeState } from '../stores/themeStore'
import type { UpgradeMode } from '../stores/uiMode'

const route = useRoute()
const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const services = hostServices()

const dockRef = ref<{ sendPrompt?: (text: string) => void; openPanel?: () => void } | null>(null)
const panelOpen = ref(false)
const isMobileViewport = ref(typeof window !== 'undefined' ? window.innerWidth <= 960 : false)

function onViewportResize(): void {
  isMobileViewport.value = window.innerWidth <= 960
}

const isPlaygroundArea = computed(() =>
  ['PlaygroundHub', 'StoreOverview', 'CampaignCenter', 'ProductList', 'StoreOrders'].includes(
    String(route.name ?? ''),
  ),
)

/** 桌面端颠覆模式工作台 → 右侧固定侧边栏；移动端（<=960px）或温和模式/首页/概念/文档 → 悬浮 Dock / 底部抽屉 */
const dockLayout = computed<'dock' | 'sidebar'>(() =>
  !isMobileViewport.value && upgradeMode.value === 'disruptive' && isPlaygroundArea.value ? 'sidebar' : 'dock',
)

watch(
  [dockLayout, panelOpen],
  ([layout, isOpen]) => {
    assistantSidebarPinned.value = layout === 'sidebar' && isOpen
  },
  { immediate: true },
)

function onOpenChange(val: boolean): void {
  panelOpen.value = val
}

const GENTLE_SUGGESTIONS = [
  '帮我建一个周末满 300 减 50 的耳机大促活动，预算 5 万，每人限领 2 张，不和会员折扣叠加',
  '把星河降噪耳机 Pro 的库存补到 500 件，价格改成 849，弹开商品编辑弹窗',
  '帮我给林知夏的异常订单弹开 100 元售后补偿弹窗',
  '带我去商品管理页，筛选出音频类目的全部商品',
]

const DISRUPTIVE_SUGGESTIONS = [
  '打开经营总览只看库存告急，同时在旁边开两个改价补货浮层：降噪耳机（补到 500 件）和机械键盘（补到 300 件）',
  '把当前焦点商品的售价改成 799，库存补到 600',
  '经营总览太乱了，今天我只看差评预警和库存告急，其他都藏起来',
  '在经营总览旁边给林知夏的异常订单开一张售后补偿浮层，按黑金 VIP 规则预填 100 元补偿券',
]

const activeSuggestions = computed(() =>
  upgradeMode.value === 'gentle' ? GENTLE_SUGGESTIONS : DISRUPTIVE_SUGGESTIONS,
)

let liveRuntime: Runtime | null = null
// 全局 Shell Ambient MCP 方法表：集中注册一次，所有路由页面自动继承，无需在每个页面重复 defineExpose
const shellMethods = {
  openOverlay: (input: OpenOverlayInput) => openOverlay(input),
  updateOverlay: (instanceId: string | undefined, patch: Record<string, unknown>) =>
    updateOverlay(instanceId, patch),
  closeOverlay: (instanceId?: string) => closeOverlay(instanceId),
  listOverlays: () => listOverlays(),
  setLayoutMode: (mode: UpgradeMode) => switchLayoutMode(mode),
  setTheme: (patch: Partial<ThemeState> & { reset?: boolean }) => setTheme(patch),
  openThemeCustomizer: (open?: boolean) => openThemeCustomizer(open),
}
const { createRuntime } = createVueHostRuntimeBinding({ router, app, services, shellMethods })

function onSelectFocus(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  setFocus(value)
}

function onRuntimeReady(runtime: Runtime): void {
  liveRuntime = runtime
  Object.defineProperty(globalThis, '__waHostRuntime', { configurable: true, get: () => liveRuntime })
  attachRuntimeToStoreBridge(runtime, [useAuthStore(), useAppStore()])
}

onMounted(() => {
  window.addEventListener('resize', onViewportResize)
  registerAssistantTrigger({
    sendPrompt: (text) => dockRef.value?.sendPrompt?.(text),
    openPanel: () => dockRef.value?.openPanel?.(),
  })
})

onUnmounted(() => {
  window.removeEventListener('resize', onViewportResize)
  assistantSidebarPinned.value = false
  registerAssistantTrigger(null)
  if (Reflect.get(globalThis, '__waHostRuntime') === liveRuntime) {
    Reflect.deleteProperty(globalThis, '__waHostRuntime')
  }
  attachRuntimeToStoreBridge(null)
  liveRuntime = null
})
</script>

<style scoped>
.focus-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(37, 99, 235, 0.045);
  font-size: 11.5px;
}
.focus-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #94a3b8;
  flex: 0 0 auto;
}
.focus-dot.active {
  background: var(--app-primary, #2563eb);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.18);
}
.focus-k {
  color: #475569;
  font-weight: 600;
  white-space: nowrap;
}
.focus-select {
  flex: 1;
  min-width: 0;
  padding: 3px 8px;
  border-radius: 7px;
  border: 1px solid rgba(37, 99, 235, 0.22);
  background: rgba(255, 255, 255, 0.9);
  color: #0f172a;
  font: inherit;
  font-weight: 500;
  outline: none;
  cursor: pointer;
}
.focus-select:focus {
  border-color: var(--app-primary, #2563eb);
}
.focus-count {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(37, 99, 235, 0.12);
  color: #1d4ed8;
  font-family: var(--app-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}
.focus-clear {
  border: 0;
  background: transparent;
  color: #64748b;
  font-size: 15px;
  line-height: 1;
  padding: 0 4px;
  cursor: pointer;
}
.focus-clear:hover {
  color: #0f172a;
}
</style>
