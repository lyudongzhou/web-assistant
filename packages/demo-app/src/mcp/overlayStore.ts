// Active MCP Tree 与双向注意力焦点（Stage + 多 Overlay 子 MCP）。
//
// 职责：
//  1. 管理屏幕上同时活着的 0~N 个 Overlay 子 MCP 实例（每个分配唯一 instanceId，如 ov-1 / ov-2）
//  2. 维护当前对话焦点 focusId（'global' | 'stage' | 'ov-xxx'），实现“点击浮窗 ↔ 助手焦点栏”双向同步
//  3. 任何变更实时通过 apiBus.report('active-mcp-tree', ...) 同步给 agent-server，供 LLM 指代消歧
import { computed, reactive, ref } from 'vue'
import { reportData } from '../utils/httpClient'

export type OverlayKind = 'rate-limit' | 'log-inspector'
export type OverlayScope = 'stage' | 'session'

export interface RateLimitOverlayState {
  service: string
  targetPath: string
  limitType: '单 IP' | '单用户' | '全局'
  qpsLimit: number
  statusCode: number
  enableCircuitBreaker: boolean
  saved?: boolean
}

export interface LogInspectorOverlayState {
  serviceFilter: string
  levelFilter: '' | 'ERROR' | 'WARN'
}

export interface OverlayInstance {
  instanceId: string
  kind: OverlayKind
  title: string
  scope: OverlayScope
  aiPulse: boolean
  state: RateLimitOverlayState | LogInspectorOverlayState
}

export interface OpenOverlayInput {
  kind: OverlayKind
  title?: string
  scope?: OverlayScope
  preset?: Record<string, unknown>
}

export const overlays = reactive<OverlayInstance[]>([])
/** 'global' = 自动判断；'stage' = 当前主舞台页面；'ov-x' = 某个具体浮层子 MCP */
export const focusId = ref<string>('stage')
export const currentStageTitle = ref<string>('首页')
export const currentStageTag = ref<string>('home')

let seq = 0

export const focusedOverlay = computed(
  () => overlays.find((item) => item.instanceId === focusId.value) ?? null,
)

export const focusLabel = computed(() => {
  if (focusId.value === 'global') return '全局（自动判断）'
  if (focusId.value === 'stage') return `主舞台 · ${currentStageTitle.value}`
  const ov = focusedOverlay.value
  return ov ? `${ov.title} (${ov.instanceId})` : `主舞台 · ${currentStageTitle.value}`
})

/** 把当前屏幕上活着的 MCP 树与注意力焦点上报给 agent-server */
export function reportActiveMcpTree(): void {
  reportData('active-mcp-tree', {
    stage: {
      tag: currentStageTag.value,
      title: currentStageTitle.value,
    },
    currentFocus: {
      id: focusId.value,
      label: focusLabel.value,
      kind:
        focusId.value === 'global'
          ? 'global'
          : focusId.value === 'stage'
            ? 'stage'
            : focusedOverlay.value?.kind ?? 'stage',
    },
    overlays: overlays.map((ov) => ({
      instanceId: ov.instanceId,
      kind: ov.kind,
      title: ov.title,
      scope: ov.scope,
      state: ov.state,
    })),
  })
}

export function setStageMeta(tag: string, title: string): void {
  const changed = currentStageTag.value !== tag
  currentStageTag.value = tag
  currentStageTitle.value = title
  // 切换主舞台时，自动回收 scope === 'stage' 的临时子 MCP（保留 session 跨页常驻浮层）
  if (changed) {
    for (let i = overlays.length - 1; i >= 0; i -= 1) {
      if (overlays[i].scope === 'stage') {
        if (focusId.value === overlays[i].instanceId) focusId.value = 'stage'
        overlays.splice(i, 1)
      }
    }
  }
  reportActiveMcpTree()
}

export function setFocus(id: string): void {
  focusId.value = id
  reportActiveMcpTree()
}

function pulseOverlay(ov: OverlayInstance): void {
  ov.aiPulse = true
  setTimeout(() => {
    ov.aiPulse = false
  }, 1500)
}

/** 打开一个新的子 MCP 浮层（支持同时打开多个，返回唯一 instanceId） */
export function openOverlay(input: OpenOverlayInput): {
  instanceId: string
  kind: OverlayKind
  title: string
  state: RateLimitOverlayState | LogInspectorOverlayState
} {
  const id = `ov-${++seq}`
  const preset = input.preset ?? {}
  let state: RateLimitOverlayState | LogInspectorOverlayState
  let defaultTitle: string

  if (input.kind === 'rate-limit') {
    const service = typeof preset.service === 'string' && preset.service ? preset.service : '支付网关'
    defaultTitle = `${service}限流`
    state = {
      service,
      targetPath: typeof preset.targetPath === 'string' ? preset.targetPath : service.includes('支付') ? '/api/pay/*' : '/api/*',
      limitType: (preset.limitType as RateLimitOverlayState['limitType']) || '单 IP',
      qpsLimit: typeof preset.qpsLimit === 'number' ? preset.qpsLimit : 200,
      statusCode: typeof preset.statusCode === 'number' ? preset.statusCode : 429,
      enableCircuitBreaker: typeof preset.enableCircuitBreaker === 'boolean' ? preset.enableCircuitBreaker : false,
      saved: false,
    }
  } else {
    const serviceFilter = typeof preset.serviceFilter === 'string' ? preset.serviceFilter : ''
    defaultTitle = serviceFilter ? `${serviceFilter}日志` : '实时日志速查'
    state = {
      serviceFilter,
      levelFilter: (preset.levelFilter as LogInspectorOverlayState['levelFilter']) || '',
    }
  }

  const instance: OverlayInstance = {
    instanceId: id,
    kind: input.kind,
    title: input.title || defaultTitle,
    scope: input.scope ?? 'session',
    aiPulse: true,
    state,
  }
  overlays.push(instance)
  focusId.value = id
  pulseOverlay(instance)
  reportActiveMcpTree()
  return {
    instanceId: instance.instanceId,
    kind: instance.kind,
    title: instance.title,
    state: { ...instance.state },
  }
}

/** 更新指定子 MCP 浮层的状态（instanceId 不传时默认作用于当前焦点浮层） */
export function updateOverlay(
  instanceId: string | undefined,
  patch: Record<string, unknown>,
): { ok: true; instanceId: string; title: string; state: unknown } | { ok: false; error: string } {
  const targetId = instanceId || (focusId.value.startsWith('ov-') ? focusId.value : '')
  const target = overlays.find((item) => item.instanceId === targetId)
  if (!target) {
    return {
      ok: false,
      error: targetId
        ? `未找到浮层实例 ${targetId}`
        : '当前焦点不是浮层子 MCP，请指定 instanceId 或先打开对应浮层',
    }
  }
  Object.assign(target.state, patch)
  if (typeof patch.service === 'string' && patch.service && target.kind === 'rate-limit') {
    target.title = `${patch.service}限流`
  }
  focusId.value = target.instanceId
  pulseOverlay(target)
  reportActiveMcpTree()
  return {
    ok: true,
    instanceId: target.instanceId,
    title: target.title,
    state: { ...target.state },
  }
}

/** 关闭指定浮层子 MCP */
export function closeOverlay(instanceId?: string): { closed: string | null; remaining: number } {
  const targetId = instanceId || (focusId.value.startsWith('ov-') ? focusId.value : overlays.at(-1)?.instanceId)
  if (!targetId) return { closed: null, remaining: overlays.length }
  const idx = overlays.findIndex((item) => item.instanceId === targetId)
  if (idx === -1) return { closed: null, remaining: overlays.length }
  overlays.splice(idx, 1)
  if (focusId.value === targetId) {
    focusId.value = overlays.at(-1)?.instanceId ?? 'stage'
  }
  reportActiveMcpTree()
  return { closed: targetId, remaining: overlays.length }
}

/** 列出当前所有活着的浮层子 MCP 与焦点 */
export function listOverlays(): { focusId: string; focusLabel: string; overlays: Array<{ instanceId: string; kind: OverlayKind; title: string; state: unknown }> } {
  reportActiveMcpTree()
  return {
    focusId: focusId.value,
    focusLabel: focusLabel.value,
    overlays: overlays.map((ov) => ({
      instanceId: ov.instanceId,
      kind: ov.kind,
      title: ov.title,
      state: { ...ov.state },
    })),
  }
}
