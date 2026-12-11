<template>
  <HostAssistantDock
    ref="dockRef"
    :create-runtime="createRuntime"
    :services="services"
    :ws-base="wsBase"
    :default-open="false"
    open-label="AI 助手"
    title="WebAssistant"
    badge="MCP UI"
    placeholder="告诉助手你想做什么（默认作用于上方选中的焦点）…"
    :suggestions="SUGGESTIONS"
    hello-title="1 个主舞台 + 多浮层子 MCP"
    hello-hint="点击屏幕上的任意浮窗或上方焦点栏，即可随时切换对话目标。"
    :show-status-line="false"
    debug
    :on-runtime-ready="onRuntimeReady"
  >
    <template #focus>
      <div class="focus-strip" aria-label="当前对话注意力焦点">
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
import { getCurrentInstance, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
import { HostAssistantDock } from '@webassistant/chat-client'
import type { Runtime } from '@webassistant/wc-runtime-vue/host'
import { useAuthStore } from '../stores/authStore'
import { useAppStore } from '../stores/appStore'
import { hostServices } from '../utils/hostServices'
import { wsBase } from '../utils/wsBase'
import { attachRuntimeToStoreBridge } from '../utils/hostStoreBridge'
import { registerAssistantTrigger } from '../utils/assistantTrigger'
import { currentStageTitle, focusId, overlays, setFocus } from '../mcp/overlayStore'

const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const services = hostServices()

const dockRef = ref<{ sendPrompt?: (text: string) => void; openPanel?: () => void } | null>(null)

const SUGGESTIONS = [
  '打开全景诊断只看异常节点，同时在旁边开两个限流浮层：支付网关（200 QPS）和订单服务（150 QPS）',
  '把当前焦点的限流 QPS 改成 350 并开启自动熔断',
  '在旁边再开一个实时日志速查浮层，只看支付网关的 ERROR',
  '把订单表实时同步到数仓，手机号做脱敏，延迟超过 10 秒告警',
]

let liveRuntime: Runtime | null = null
const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })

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
  registerAssistantTrigger({
    sendPrompt: (text) => dockRef.value?.sendPrompt?.(text),
    openPanel: () => dockRef.value?.openPanel?.(),
  })
})

onUnmounted(() => {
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
