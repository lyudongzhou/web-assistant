<template>
  <!-- 多浮层子 MCP 宿主：支持自由拖拽、最小化到任务条、最大化铺满主舞台、点击置顶与切换对话焦点 -->
  <div v-if="overlays.length" class="overlay-layer" :class="{ 'is-dragging': draggingId !== null }">
    <article
      v-for="ov in visibleOverlays"
      :key="ov.instanceId"
      class="ov-card"
      :class="{
        focused: focusId === ov.instanceId,
        pulsing: ov.aiPulse,
        maximized: ov.windowState === 'maximized',
        dragging: draggingId === ov.instanceId,
        'is-dark': isOverlayDark,
      }"
      :style="cardStyle(ov)"
      @mousedown="bringOverlayToFront(ov.instanceId)"
    >
      <header
        class="ov-head"
        :class="{ draggable: ov.windowState === 'normal' }"
        @pointerdown="onHeaderPointerDown($event, ov)"
        @dblclick="toggleMaximize(ov)"
      >
        <span class="ov-id">{{ ov.instanceId }}</span>
        <strong class="ov-title" :title="ov.title">{{ ov.title }}</strong>
        <span v-if="ov.aiPulse" class="ov-pill ai">AI 已调整</span>
        <span v-else-if="focusId === ov.instanceId" class="ov-pill focus">焦点</span>
        <div class="ov-controls">
          <button
            type="button"
            class="ov-win-btn"
            title="最小化到左下角任务条"
            aria-label="最小化"
            @click.stop="setOverlayWindowState(ov.instanceId, 'minimized')"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
              <path d="M2 6h8" />
            </svg>
          </button>
          <button
            type="button"
            class="ov-win-btn"
            :title="ov.windowState === 'maximized' ? '还原窗口大小' : '最大化铺满主舞台'"
            :aria-label="ov.windowState === 'maximized' ? '还原' : '最大化'"
            @click.stop="toggleMaximize(ov)"
          >
            <svg v-if="ov.windowState !== 'maximized'" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="2" y="2" width="8" height="8" rx="1.4" />
            </svg>
            <svg v-else width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4">
              <rect x="2" y="3.5" width="6.5" height="6.5" rx="1.2" />
              <path d="M4 3.5V2.6c0-.4.3-.6.6-.6h4.8c.4 0 .6.3.6.6v4.8c0 .4-.3.6-.6.6H8.5" />
            </svg>
          </button>
          <button
            type="button"
            class="ov-win-btn close"
            title="关闭浮层"
            aria-label="关闭"
            @click.stop="closeOverlay(ov.instanceId)"
          >
            ×
          </button>
        </div>
      </header>

      <!-- 扩展点：若宿主通过 registerOverlayRenderer(kind, Component) 注册了自定义渲染器，优先使用 -->
      <component
        :is="getOverlayRenderer(ov.kind)"
        v-if="getOverlayRenderer(ov.kind)"
        :overlay="ov"
        @change="onManualChange(ov)"
        @close="closeOverlay(ov.instanceId)"
      />

      <!-- 子 MCP 1：商品改价补货浮层 -->
      <div v-else-if="ov.kind === 'sku-adjust'" class="ov-body">
        <div class="field-row">
          <label>商品名称</label>
          <el-input
            v-model="(ov.state as SkuAdjustOverlayState).productName"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>售价 (¥)</label>
            <el-input-number
              v-model="(ov.state as SkuAdjustOverlayState).price"
              size="small"
              :min="1"
              :max="99999"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>库存 (件)</label>
            <el-input-number
              v-model="(ov.state as SkuAdjustOverlayState).stock"
              size="small"
              :min="0"
              :max="99999"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-row">
          <label>营销标签</label>
          <el-input
            v-model="(ov.state as SkuAdjustOverlayState).discountTag"
            size="small"
            placeholder="如：大促直降 / 现货速发"
            @change="onManualChange(ov)"
          />
        </div>

        <footer class="ov-foot">
          <span class="ov-hint">
            {{ (ov.state as SkuAdjustOverlayState).saved ? '已同步更新商品库' : '核对后点击确认生效' }}
          </span>
          <el-button
            type="primary"
            size="small"
            :disabled="(ov.state as SkuAdjustOverlayState).saved"
            @click.stop="saveSkuOverlay(ov)"
          >
            {{ (ov.state as SkuAdjustOverlayState).saved ? '已生效' : '确认调价补货' }}
          </el-button>
        </footer>
      </div>

      <!-- 子 MCP 2：客诉退款补偿浮层 -->
      <div v-else-if="ov.kind === 'refund-care'" class="ov-body">
        <div class="field-grid">
          <div class="field-row">
            <label>客户姓名</label>
            <el-input
              v-model="(ov.state as RefundCareOverlayState).customerName"
              size="small"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>会员等级</label>
            <el-input
              v-model="(ov.state as RefundCareOverlayState).vipLevel"
              size="small"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>关联订单</label>
            <el-input
              v-model="(ov.state as RefundCareOverlayState).orderId"
              size="small"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>补偿券金额 (¥)</label>
            <el-input-number
              v-model="(ov.state as RefundCareOverlayState).couponAmount"
              size="small"
              :min="0"
              :max="2000"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-row">
          <label>处理方案</label>
          <el-select
            v-model="(ov.state as RefundCareOverlayState).solution"
            size="small"
            style="width: 100%"
            @change="onManualChange(ov)"
          >
            <el-option label="加急补发 + 优惠券" value="加急补发 + 优惠券" />
            <el-option label="仅退款不退货" value="仅退款不退货" />
            <el-option label="退货退款 + 运费险" value="退货退款 + 运费险" />
          </el-select>
        </div>
        <div class="field-row">
          <label>客服备注</label>
          <el-input
            v-model="(ov.state as RefundCareOverlayState).note"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>

        <footer class="ov-foot">
          <span class="ov-hint">
            {{ (ov.state as RefundCareOverlayState).saved ? '补偿工单已发出' : '涉及资金，由人工确认' }}
          </span>
          <el-button
            type="primary"
            size="small"
            :disabled="(ov.state as RefundCareOverlayState).saved"
            @click.stop="saveRefundOverlay(ov)"
          >
            {{ (ov.state as RefundCareOverlayState).saved ? '已发出' : '确认发出补偿' }}
          </el-button>
        </footer>
      </div>

      <!-- 子 MCP 3：营销大促活动新建浮层 -->
      <div v-else class="ov-body">
        <div class="field-row">
          <label>活动名称</label>
          <el-input
            v-model="(ov.state as CampaignCreateOverlayState).name"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>适用类目</label>
            <el-select
              v-model="(ov.state as CampaignCreateOverlayState).category"
              size="small"
              style="width: 100%"
              @change="onManualChange(ov)"
            >
              <el-option label="音频耳机" value="音频耳机" />
              <el-option label="键鼠外设" value="键鼠外设" />
              <el-option label="移动电源" value="移动电源" />
              <el-option label="全店通用" value="全店通用" />
            </el-select>
          </div>
          <div class="field-row">
            <label>通知渠道</label>
            <el-select
              v-model="(ov.state as CampaignCreateOverlayState).notifyChannel"
              size="small"
              style="width: 100%"
              @change="onManualChange(ov)"
            >
              <el-option label="短信" value="短信" />
              <el-option label="站内信" value="站内信" />
              <el-option label="微信服务通知" value="微信服务通知" />
            </el-select>
          </div>
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>满减门槛 (¥)</label>
            <el-input-number
              v-model="(ov.state as CampaignCreateOverlayState).threshold"
              size="small"
              :min="1"
              :max="99999"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>立减金额 (¥)</label>
            <el-input-number
              v-model="(ov.state as CampaignCreateOverlayState).discount"
              size="small"
              :min="1"
              :max="9999"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>预算上限 (¥)</label>
            <el-input-number
              v-model="(ov.state as CampaignCreateOverlayState).budget"
              size="small"
              :min="1000"
              :step="5000"
              :max="1000000"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>每人限领 (张)</label>
            <el-input-number
              v-model="(ov.state as CampaignCreateOverlayState).perUserLimit"
              size="small"
              :min="1"
              :max="20"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-row switch-row">
          <label>叠加会员折扣</label>
          <el-switch
            v-model="(ov.state as CampaignCreateOverlayState).stackableWithVip"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>

        <footer class="ov-foot">
          <span class="ov-hint">
            {{ (ov.state as CampaignCreateOverlayState).saved ? '已写入营销活动列表' : '核对预算后人工确认发布' }}
          </span>
          <el-button
            type="primary"
            size="small"
            :disabled="(ov.state as CampaignCreateOverlayState).saved"
            @click.stop="saveCampaignOverlay(ov)"
          >
            {{ (ov.state as CampaignCreateOverlayState).saved ? '已发布' : '确认发布活动' }}
          </el-button>
        </footer>
      </div>
    </article>

    <!-- 最小化任务条：收起的子 MCP 浮层停靠在主舞台左下角，点一下立刻恢复并置顶 -->
    <div v-if="minimizedOverlays.length" class="min-bar" aria-label="已最小化的子 MCP 浮层">
      <div
        v-for="ov in minimizedOverlays"
        :key="ov.instanceId"
        class="min-pill"
        :class="{ pulsing: ov.aiPulse }"
      >
        <button
          type="button"
          class="min-restore"
          :title="`恢复「${ov.title}」`"
          @click="setOverlayWindowState(ov.instanceId, 'normal')"
        >
          <span class="ov-id">{{ ov.instanceId }}</span>
          <span class="min-title">{{ ov.title }}</span>
        </button>
        <button
          type="button"
          class="min-close"
          title="关闭浮层"
          aria-label="关闭"
          @click.stop="closeOverlay(ov.instanceId)"
        >
          ×
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  bringOverlayToFront,
  closeOverlay,
  focusId,
  moveOverlay,
  notifyDomainMutated,
  overlays,
  reportActiveMcpTree,
  setOverlayWindowState,
  type CampaignCreateOverlayState,
  type OverlayInstance,
  type RefundCareOverlayState,
  type SkuAdjustOverlayState,
} from '../mcp/overlayStore'
import { assistantSidebarPinned } from '../stores/uiMode'
import { isOverlayDark } from '../stores/themeStore'
import { getOverlayRenderer } from '../mcp/overlayRegistry'
import { loadCampaigns, loadProducts, saveCampaigns, saveProducts } from '../data/retailData'
import { reportData } from '../utils/httpClient'

const visibleOverlays = computed(() => overlays.filter((ov) => ov.windowState !== 'minimized'))
const minimizedOverlays = computed(() => overlays.filter((ov) => ov.windowState === 'minimized'))
const draggingId = ref<string | null>(null)

function getRightReservedWidth(): number {
  if (typeof window === 'undefined') return 0
  return assistantSidebarPinned.value && window.innerWidth > 1024 ? 400 : 0
}

function cardStyle(ov: OverlayInstance): Record<string, string> {
  if (ov.windowState === 'maximized') {
    const rightGap = getRightReservedWidth() + 16
    return {
      left: '16px',
      top: '68px',
      right: `${rightGap}px`,
      bottom: '16px',
      width: 'auto',
      zIndex: String(ov.zIndex + 200),
    }
  }
  return {
    left: `${ov.x}px`,
    top: `${ov.y}px`,
    zIndex: String(ov.zIndex),
  }
}

function clampOverlayPos(x: number, y: number, cardW: number, cardH: number): { x: number; y: number } {
  const pad = 12
  const rightLimit = Math.max(pad, window.innerWidth - getRightReservedWidth() - cardW - pad)
  const bottomLimit = Math.max(68, window.innerHeight - Math.min(cardH, 120) - pad)
  return {
    x: Math.min(Math.max(pad, Math.round(x)), rightLimit),
    y: Math.min(Math.max(64, Math.round(y)), bottomLimit),
  }
}

function toggleMaximize(ov: OverlayInstance): void {
  setOverlayWindowState(ov.instanceId, ov.windowState === 'maximized' ? 'normal' : 'maximized')
}

function onHeaderPointerDown(event: PointerEvent, ov: OverlayInstance): void {
  if (event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, a, input, select')) return
  bringOverlayToFront(ov.instanceId)
  if (ov.windowState !== 'normal') return

  const cardEl = (event.currentTarget as HTMLElement | null)?.closest('.ov-card') as HTMLElement | null
  const cardW = cardEl?.offsetWidth ?? 332
  const cardH = cardEl?.offsetHeight ?? 340
  const startX = event.clientX
  const startY = event.clientY
  const originX = ov.x
  const originY = ov.y

  draggingId.value = ov.instanceId

  const onMove = (ev: PointerEvent) => {
    const clamped = clampOverlayPos(originX + (ev.clientX - startX), originY + (ev.clientY - startY), cardW, cardH)
    moveOverlay(ov.instanceId, clamped.x, clamped.y)
  }

  const onUp = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    draggingId.value = null
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function onWindowResize(): void {
  for (const ov of overlays) {
    if (ov.windowState === 'normal') {
      const clamped = clampOverlayPos(ov.x, ov.y, 332, 340)
      moveOverlay(ov.instanceId, clamped.x, clamped.y)
    }
  }
}

onMounted(() => {
  window.addEventListener('resize', onWindowResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowResize)
})

function onManualChange(ov: OverlayInstance): void {
  if (ov.kind === 'sku-adjust') {
    const s = ov.state as SkuAdjustOverlayState
    if (s.productName.trim()) ov.title = `${s.productName.trim()}·改价补货`
    s.saved = false
  } else if (ov.kind === 'refund-care') {
    const s = ov.state as RefundCareOverlayState
    if (s.customerName.trim()) ov.title = `${s.customerName.trim()}·售后补偿`
    s.saved = false
  } else {
    const s = ov.state as CampaignCreateOverlayState
    if (s.name.trim()) ov.title = `${s.name.trim()}·大促配置`
    s.saved = false
  }
  reportActiveMcpTree()
}

function saveSkuOverlay(ov: OverlayInstance): void {
  const s = ov.state as SkuAdjustOverlayState
  const list = loadProducts()
  const hit = list.find((p) => p.sku === s.sku || p.name.includes(s.productName) || s.productName.includes(p.name))
  if (hit) {
    hit.price = s.price
    hit.stock = s.stock
    hit.status = s.stock <= 15 ? '库存告急' : '正常在售'
    hit.discountTag = s.discountTag
    saveProducts(list)
  }
  s.saved = true
  notifyDomainMutated()
  ElMessage.success(`已更新「${s.productName}」：¥${s.price} / 库存 ${s.stock} 件`)
  reportData('overlay-sku-saved', { instanceId: ov.instanceId, ...s })
  reportActiveMcpTree()
}

function saveRefundOverlay(ov: OverlayInstance): void {
  const s = ov.state as RefundCareOverlayState
  s.saved = true
  notifyDomainMutated()
  ElMessage.success(`已向「${s.customerName}」发出 ${s.solution}（补偿 ¥${s.couponAmount}）`)
  reportData('overlay-refund-saved', { instanceId: ov.instanceId, ...s })
  reportActiveMcpTree()
}

function saveCampaignOverlay(ov: OverlayInstance): void {
  const s = ov.state as CampaignCreateOverlayState
  const list = loadCampaigns()
  list.unshift({
    id: `cmp-${Date.now().toString(36)}`,
    name: s.name || '限时满减大促',
    category: s.category,
    threshold: s.threshold,
    discount: s.discount,
    perUserLimit: s.perUserLimit,
    budget: s.budget,
    stackableWithVip: s.stackableWithVip,
    notifyChannel: s.notifyChannel,
    status: '进行中',
  })
  saveCampaigns(list)
  s.saved = true
  notifyDomainMutated()
  ElMessage.success(`活动「${s.name}」已发布（满 ${s.threshold} 减 ${s.discount}，预算 ¥${s.budget.toLocaleString()}）`)
  reportData('overlay-campaign-saved', { instanceId: ov.instanceId, ...s })
  reportActiveMcpTree()
}
</script>

<style scoped>
.overlay-layer {
  position: fixed;
  inset: 0;
  z-index: 40;
  pointer-events: none;
}
.overlay-layer.is-dragging {
  user-select: none;
}
.ov-card {
  position: fixed;
  pointer-events: auto;
  width: 332px;
  max-width: calc(100vw - 24px);
  display: flex;
  flex-direction: column;
  border-radius: var(--ov-radius, 16px);
  background: var(--ov-bg, rgba(255, 255, 255, 0.95));
  color: var(--ov-text, var(--app-text));
  backdrop-filter: blur(22px) saturate(170%);
  -webkit-backdrop-filter: blur(22px) saturate(170%);
  border: 1px solid var(--ov-border, rgba(15, 23, 42, 0.12));
  box-shadow: var(--ov-shadow, 0 20px 48px -14px rgba(15, 23, 42, 0.24), 0 2px 6px rgba(15, 23, 42, 0.06));
  overflow: hidden;
  transition: border-color 0.2s ease, box-shadow 0.22s ease, background 0.22s ease;
  animation: ov-in 0.22s var(--app-ease);
}
.ov-card.dragging {
  transition: none;
  box-shadow: 0 28px 60px -12px rgba(15, 23, 42, 0.3), 0 4px 10px rgba(37, 99, 235, 0.14);
}
.ov-card.maximized {
  border-radius: 18px;
  box-shadow: 0 28px 64px -16px rgba(15, 23, 42, 0.28);
}
.ov-card.maximized .ov-body {
  flex: 1;
  overflow-y: auto;
  max-width: 680px;
  width: 100%;
  margin: 0 auto;
  padding: 22px 24px;
}
@keyframes ov-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
.ov-card.focused {
  border-color: var(--ov-focus-border, var(--app-primary));
  box-shadow: 0 0 0 3px var(--app-primary-ring), var(--ov-shadow, 0 20px 48px -14px rgba(37, 99, 235, 0.26));
}
.ov-card.pulsing {
  border-color: var(--ov-focus-border, var(--app-primary));
  box-shadow: 0 0 0 5px rgba(37, 99, 235, 0.24), 0 20px 50px -12px rgba(37, 99, 235, 0.32);
}
.ov-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 10px 10px 12px;
  border-bottom: 1px solid var(--ov-border, var(--app-border));
  background: var(--ov-head-bg, rgba(248, 250, 252, 0.88));
}
.ov-head.draggable {
  cursor: grab;
  touch-action: none;
}
.ov-card.dragging .ov-head.draggable {
  cursor: grabbing;
}
.ov-id {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.06);
  font-family: var(--app-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--app-text-secondary);
}
.ov-title {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ov-text, var(--app-text));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ov-card.is-dark .ov-id {
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
}
.ov-card.is-dark .ov-win-btn {
  color: #94a3b8;
}
.ov-card.is-dark .ov-win-btn:hover {
  background: rgba(148, 163, 184, 0.16);
  color: #f8fafc;
}
.ov-card.is-dark .field-row label,
.ov-card.is-dark .ov-hint {
  color: #94a3b8;
}
.ov-pill {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}
.ov-pill.focus {
  background: var(--app-primary-weak);
  color: var(--app-primary);
}
.ov-pill.ai {
  background: var(--app-primary);
  color: #fff;
}
.ov-controls {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 2px;
}
.ov-win-btn {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--app-text-muted);
  display: grid;
  place-items: center;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}
.ov-win-btn:hover {
  background: rgba(15, 23, 42, 0.08);
  color: var(--app-text);
}
.ov-win-btn.close:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}
.ov-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.field-row label {
  font-size: 11px;
  font-weight: 500;
  color: var(--app-text-secondary);
}
.switch-row {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.ov-foot {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--app-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ov-hint {
  font-size: 11px;
  color: var(--app-text-muted);
}

/* 左下角最小化任务条 */
.min-bar {
  position: fixed;
  left: 20px;
  bottom: 18px;
  z-index: 400;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  max-width: calc(100vw - 440px);
  pointer-events: none;
}
.min-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 10px 24px -10px rgba(15, 23, 42, 0.22);
  overflow: hidden;
  transition: transform 0.16s var(--app-ease), border-color 0.16s ease;
}
.min-pill:hover {
  transform: translateY(-2px);
  border-color: rgba(37, 99, 235, 0.42);
}
.min-pill.pulsing {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.2);
}
.min-restore {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px 6px 8px;
  border: 0;
  background: transparent;
  color: var(--app-text);
  font: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}
.min-title {
  max-width: 170px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.min-close {
  width: 24px;
  height: 28px;
  border: 0;
  border-left: 1px solid rgba(15, 23, 42, 0.07);
  background: transparent;
  color: var(--app-text-muted);
  font-size: 14px;
  cursor: pointer;
}
.min-close:hover {
  background: rgba(239, 68, 68, 0.1);
  color: #dc2626;
}
@media (max-width: 1024px) {
  .min-bar {
    max-width: calc(100vw - 32px);
    bottom: 76px;
  }
}
@media (max-width: 768px) {
  .ov-card,
  .ov-card.maximized {
    left: 12px !important;
    right: 12px !important;
    top: 64px !important;
    bottom: auto !important;
    width: auto !important;
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 148px);
  }
  .ov-body {
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .ov-head.draggable {
    cursor: default;
    touch-action: auto;
  }
  .min-bar {
    left: 12px;
    right: 12px;
    bottom: calc(68px + env(safe-area-inset-bottom, 0px));
    max-width: calc(100vw - 24px);
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .min-pill {
    flex: 0 0 auto;
  }
}
</style>
