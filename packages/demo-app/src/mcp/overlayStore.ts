// Active MCP Tree + Shell Ambient MCP + 双向注意力焦点。
//
// 统一管理：
//  1. Shell Ambient MCP：应用外壳的「温和升级（gentle，左菜单）」与「颠覆升级（disruptive，无菜单）」双模式
//  2. Stage MCP：当前主舞台页面（对应真实路由，永远 1 个）
//  3. Overlay MCPs：0~N 个并发原子子浮层（商品调价补货 sku-adjust / 客诉退款补偿 refund-care）
//  4. Attention Focus：屏幕浮窗 ↔ 助手焦点栏双向同步，实时上报给 agent-server
import { computed, reactive, ref } from 'vue'
import { reportData } from '../utils/httpClient'
import { upgradeMode, setUpgradeMode, type UpgradeMode } from '../stores/uiMode'
import { setTheme, themeState, type ThemeState } from '../stores/themeStore'

export type OverlayKind = 'sku-adjust' | 'refund-care' | 'campaign-create' | 'theme-customizer'
export type OverlayScope = 'stage' | 'session'

export interface SkuAdjustOverlayState {
  productName: string
  sku: string
  price: number
  stock: number
  discountTag: string
  saved?: boolean
}

export interface RefundCareOverlayState {
  customerName: string
  orderId: string
  vipLevel: string
  solution: '加急补发 + 优惠券' | '仅退款不退货' | '退货退款 + 运费险'
  couponAmount: number
  note: string
  saved?: boolean
}

export interface CampaignCreateOverlayState {
  name: string
  category: string
  threshold: number
  discount: number
  perUserLimit: number
  budget: number
  stackableWithVip: boolean
  notifyChannel: '短信' | '站内信' | '微信服务通知'
  saved?: boolean
}

export type OverlayWindowState = 'normal' | 'minimized' | 'maximized'

export interface OverlayInstance {
  instanceId: string
  kind: OverlayKind
  title: string
  scope: OverlayScope
  aiPulse: boolean
  windowState: OverlayWindowState
  x: number
  y: number
  zIndex: number
  state: SkuAdjustOverlayState | RefundCareOverlayState | CampaignCreateOverlayState | ThemeState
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

/** 简单的领域变更版本号（浮层保存后自增，主舞台列表可响应刷新） */
export const domainMutationVersion = ref(0)

let seq = 0
let zSeq = 120

export const focusedOverlay = computed(
  () => overlays.find((item) => item.instanceId === focusId.value) ?? null,
)

export const focusLabel = computed(() => {
  if (focusId.value === 'global') return '全局（自动判断）'
  if (focusId.value === 'stage') return `主舞台 · ${currentStageTitle.value}`
  const ov = focusedOverlay.value
  return ov ? `${ov.title} (${ov.instanceId})` : `主舞台 · ${currentStageTitle.value}`
})

/** 上报完整 Active MCP Tree（含外壳双模式、主舞台、浮层列表与当前注意力焦点） */
export function reportActiveMcpTree(): void {
  reportData('active-mcp-tree', {
    shell: {
      layoutMode: upgradeMode.value,
      sidebarVisible: upgradeMode.value === 'gentle',
    },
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

/** Shell Ambient MCP 动作：切换「温和升级（左菜单）」或「颠覆升级（无菜单）」 */
export function switchLayoutMode(mode: UpgradeMode): { layoutMode: UpgradeMode; sidebarVisible: boolean } {
  setUpgradeMode(mode)
  if (mode === 'gentle') {
    overlays.splice(0, overlays.length)
    focusId.value = 'stage'
  }
  reportActiveMcpTree()
  return { layoutMode: mode, sidebarVisible: mode === 'gentle' }
}

export function setStageMeta(tag: string, title: string): void {
  const changed = currentStageTag.value !== tag
  currentStageTag.value = tag
  currentStageTitle.value = title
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

/** 打开一个独立子 MCP 浮层（支持同时打开多个，返回唯一 instanceId） */
export function openOverlay(input: OpenOverlayInput): {
  instanceId: string
  kind: OverlayKind
  title: string
  state: SkuAdjustOverlayState | RefundCareOverlayState | CampaignCreateOverlayState | ThemeState
} {
  // theme-customizer 是全局外壳配置浮层，温和/颠覆两种模式均可打开；其余业务浮层仅在颠覆模式下开放
  if (upgradeMode.value === 'gentle' && input.kind !== 'theme-customizer') {
    throw new Error(
      '当前处于温和升级模式（gentle），不支持多浮层 openOverlay。请改为 render 到对应页面并调用原生弹窗方法（openCreateDrawer / openEditDialog / openRefundDialog）。',
    )
  }
  const preset = input.preset ?? {}
  if (input.kind === 'theme-customizer') {
    const applied = setTheme(preset as Partial<ThemeState> & { reset?: boolean })
    const existing = overlays.find((item) => item.kind === 'theme-customizer')
    if (existing) {
      Object.assign(existing.state, applied)
      existing.windowState = 'normal'
      existing.zIndex = ++zSeq
      focusId.value = existing.instanceId
      pulseOverlay(existing)
      reportActiveMcpTree()
      return {
        instanceId: existing.instanceId,
        kind: existing.kind,
        title: existing.title,
        state: { ...existing.state },
      }
    }
  }
  const id = `ov-${++seq}`
  let state: SkuAdjustOverlayState | RefundCareOverlayState | CampaignCreateOverlayState | ThemeState
  let defaultTitle: string

  if (input.kind === 'sku-adjust') {
    const productName =
      typeof preset.productName === 'string' && preset.productName ? preset.productName : '星河降噪耳机 Pro'
    const skuMap: Record<string, { sku: string; price: number; stock: number }> = {
      降噪耳机: { sku: 'SKU-HP-01', price: 899, stock: 12 },
      机械键盘: { sku: 'SKU-KB-02', price: 499, stock: 8 },
      充电宝: { sku: 'SKU-PB-03', price: 169, stock: 5 },
      显示器: { sku: 'SKU-MN-04', price: 1299, stock: 64 },
    }
    const matched = Object.entries(skuMap).find(([k]) => productName.includes(k))?.[1]
    defaultTitle = `${productName}·改价补货`
    state = {
      productName,
      sku: typeof preset.sku === 'string' ? preset.sku : matched?.sku ?? 'SKU-CUSTOM',
      price: typeof preset.price === 'number' ? preset.price : matched?.price ?? 599,
      stock: typeof preset.stock === 'number' ? preset.stock : matched?.stock ?? 200,
      discountTag: typeof preset.discountTag === 'string' ? preset.discountTag : '大促直降',
      saved: false,
    }
  } else if (input.kind === 'refund-care') {
    const customerName =
      typeof preset.customerName === 'string' && preset.customerName ? preset.customerName : '林知夏'
    defaultTitle = `${customerName}·售后补偿`
    state = {
      customerName,
      orderId: typeof preset.orderId === 'string' ? preset.orderId : 'ORD-2026-8842',
      vipLevel: typeof preset.vipLevel === 'string' ? preset.vipLevel : '黑金 VIP',
      solution:
        (preset.solution as RefundCareOverlayState['solution']) || '加急补发 + 优惠券',
      couponAmount: typeof preset.couponAmount === 'number' ? preset.couponAmount : 100,
      note: typeof preset.note === 'string' ? preset.note : '物流延迟超 48h，按黑金 VIP 规则优先补偿',
      saved: false,
    }
  } else if (input.kind === 'theme-customizer') {
    defaultTitle = '外观与扩展实验室'
    state = { ...themeState }
  } else {
    const name = typeof preset.name === 'string' && preset.name ? preset.name : '周末限时满减大促'
    defaultTitle = `${name}·大促配置`
    state = {
      name,
      category: typeof preset.category === 'string' && preset.category ? preset.category : '音频耳机',
      threshold: typeof preset.threshold === 'number' ? preset.threshold : 300,
      discount: typeof preset.discount === 'number' ? preset.discount : 50,
      perUserLimit: typeof preset.perUserLimit === 'number' ? preset.perUserLimit : 2,
      budget: typeof preset.budget === 'number' ? preset.budget : 50000,
      stackableWithVip: typeof preset.stackableWithVip === 'boolean' ? preset.stackableWithVip : false,
      notifyChannel:
        (preset.notifyChannel as CampaignCreateOverlayState['notifyChannel']) || '短信',
      saved: false,
    }
  }

  const existingNormal = overlays.filter((item) => item.windowState !== 'minimized').length
  const rightInset = typeof window !== 'undefined' && window.innerWidth > 1024 ? 420 : 24
  const availW = typeof window !== 'undefined' ? Math.max(360, window.innerWidth - rightInset) : 820
  const availH = typeof window !== 'undefined' ? Math.max(460, window.innerHeight) : 760
  const cardW = 330
  const cardH = input.kind === 'campaign-create' ? 420 : 350
  const rawX = 24 + (existingNormal % 3) * (cardW + 18)
  const x = rawX + cardW <= availW ? rawX : Math.max(24, 24 + (existingNormal % 4) * 34)
  const y = Math.max(76, Math.min(availH - cardH - 28, availH - cardH - 28 - Math.floor(existingNormal / 3) * 36))

  const instance: OverlayInstance = {
    instanceId: id,
    kind: input.kind,
    title: input.title || defaultTitle,
    scope: input.scope ?? 'session',
    aiPulse: true,
    windowState: 'normal',
    x,
    y,
    zIndex: ++zSeq,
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

/** 置顶并聚焦指定浮层窗口 */
export function bringOverlayToFront(instanceId: string): void {
  const target = overlays.find((item) => item.instanceId === instanceId)
  if (!target) return
  target.zIndex = ++zSeq
  setFocus(instanceId)
}

/** 更新浮层窗口自由坐标（拖拽结束/过程中调用） */
export function moveOverlay(instanceId: string, x: number, y: number): void {
  const target = overlays.find((item) => item.instanceId === instanceId)
  if (!target) return
  target.x = x
  target.y = y
}

/** 切换浮层窗口状态：normal / minimized / maximized */
export function setOverlayWindowState(instanceId: string, next: OverlayWindowState): void {
  const target = overlays.find((item) => item.instanceId === instanceId)
  if (!target) return
  target.windowState = next
  if (next === 'minimized') {
    if (focusId.value === instanceId) {
      const topVisible = [...overlays]
        .filter((item) => item.instanceId !== instanceId && item.windowState !== 'minimized')
        .sort((a, b) => b.zIndex - a.zIndex)[0]
      focusId.value = topVisible?.instanceId ?? 'stage'
    }
    reportActiveMcpTree()
  } else {
    bringOverlayToFront(instanceId)
  }
}

/** 更新指定子 MCP 浮层（不传 instanceId 时默认作用于当前对话焦点浮层） */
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
  if (target.kind === 'theme-customizer') {
    const applied = setTheme(patch as Partial<ThemeState> & { reset?: boolean })
    Object.assign(target.state, applied)
  }
  if (target.kind === 'sku-adjust' && typeof patch.productName === 'string' && patch.productName) {
    target.title = `${patch.productName}·改价补货`
  }
  if (target.kind === 'refund-care' && typeof patch.customerName === 'string' && patch.customerName) {
    target.title = `${patch.customerName}·售后补偿`
  }
  if (target.kind === 'campaign-create' && typeof patch.name === 'string' && patch.name) {
    target.title = `${patch.name}·大促配置`
  }
  if (target.windowState === 'minimized') {
    target.windowState = 'normal'
  }
  target.zIndex = ++zSeq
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

/** 列出当前所有活着的浮层子 MCP、外壳模式与焦点 */
export function listOverlays() {
  reportActiveMcpTree()
  return {
    layoutMode: upgradeMode.value,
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

export function notifyDomainMutated(): void {
  domainMutationVersion.value += 1
}
