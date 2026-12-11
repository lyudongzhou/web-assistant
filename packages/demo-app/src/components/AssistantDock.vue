<template>
  <HostAssistantDock
    ref="dockRef"
    :create-runtime="createRuntime"
    :services="services"
    :ws-base="wsBase"
    :default-open="false"
    open-label="AI 助手"
    title="WebAssistant"
    badge="Intent UI"
    placeholder="告诉我你想配置什么，或只想看哪部分内容…"
    :suggestions="SUGGESTIONS"
    hello-title="不用翻菜单，直接说目标"
    hello-hint="我会替你穿透多层页面与弹窗完成预填，或将复杂视图裁剪为你此刻关心的部分；提交永远交由你确认。"
    :show-status-line="false"
    debug
    :on-runtime-ready="onRuntimeReady"
  />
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

const router = useRouter()
const app = getCurrentInstance()?.appContext.app
const services = hostServices()

const dockRef = ref<{ sendPrompt?: (text: string) => void; openPanel?: () => void } | null>(null)

const SUGGESTIONS = [
  '给支付网关加一条单 IP 每秒 200 次的限流，触发后返回 429 并开启熔断',
  '把订单表实时同步到数仓，手机号做脱敏，延迟超过 10 秒告警',
  '全景页太乱了，我只想看资源费用和异常日志',
  '只看高延迟的异常节点，表格只留节点名、区域和 P99',
]

let liveRuntime: Runtime | null = null
const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })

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
