<template>
  <!-- 多浮层子 MCP 宿主：支持并发打开多个原子浮窗（改价补货 / 客诉退款补偿），点击即切换对话焦点 -->
  <div v-if="overlays.length" class="overlay-rack" aria-label="已打开的子 MCP 浮层">
    <article
      v-for="ov in overlays"
      :key="ov.instanceId"
      class="ov-card"
      :class="{
        focused: focusId === ov.instanceId,
        pulsing: ov.aiPulse,
      }"
      @mousedown="setFocus(ov.instanceId)"
    >
      <header class="ov-head">
        <span class="ov-id">{{ ov.instanceId }}</span>
        <strong class="ov-title">{{ ov.title }}</strong>
        <span v-if="ov.aiPulse" class="ov-pill ai">AI 已调整</span>
        <span v-else-if="focusId === ov.instanceId" class="ov-pill focus">当前焦点</span>
        <button type="button" class="ov-close" title="关闭浮层" @click.stop="closeOverlay(ov.instanceId)">×</button>
      </header>

      <!-- 子 MCP 1：商品改价补货浮层 -->
      <div v-if="ov.kind === 'sku-adjust'" class="ov-body">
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
      <div v-else class="ov-body">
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
    </article>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import {
  closeOverlay,
  focusId,
  notifyDomainMutated,
  overlays,
  reportActiveMcpTree,
  setFocus,
  type OverlayInstance,
  type RefundCareOverlayState,
  type SkuAdjustOverlayState,
} from '../mcp/overlayStore'
import { loadProducts, saveProducts } from '../data/retailData'
import { reportData } from '../utils/httpClient'

function onManualChange(ov: OverlayInstance): void {
  if (ov.kind === 'sku-adjust') {
    const s = ov.state as SkuAdjustOverlayState
    if (s.productName.trim()) ov.title = `${s.productName.trim()}·改价补货`
    s.saved = false
  } else {
    const s = ov.state as RefundCareOverlayState
    if (s.customerName.trim()) ov.title = `${s.customerName.trim()}·售后补偿`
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
</script>

<style scoped>
.overlay-rack {
  position: fixed;
  left: 22px;
  bottom: 22px;
  z-index: 40;
  display: flex;
  align-items: flex-end;
  gap: 14px;
  max-width: calc(100vw - 486px);
  overflow-x: auto;
  padding: 6px 4px 2px;
  pointer-events: none;
}
.ov-card {
  pointer-events: auto;
  flex: 0 0 310px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(22px) saturate(170%);
  -webkit-backdrop-filter: blur(22px) saturate(170%);
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 18px 44px -14px rgba(15, 23, 42, 0.22), 0 2px 6px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  transition: transform 0.22s var(--app-ease), border-color 0.2s ease, box-shadow 0.22s ease;
  animation: ov-in 0.24s var(--app-ease);
}
@keyframes ov-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
.ov-card.focused {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 3px var(--app-primary-ring), 0 20px 48px -14px rgba(37, 99, 235, 0.26);
}
.ov-card.pulsing {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 5px rgba(37, 99, 235, 0.24), 0 20px 50px -12px rgba(37, 99, 235, 0.32);
}
.ov-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.85);
  cursor: pointer;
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
  font-size: 12.5px;
  font-weight: 600;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ov-pill {
  margin-left: auto;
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
.ov-close {
  margin-left: 4px;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--app-text-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
.ov-close:hover {
  background: rgba(15, 23, 42, 0.07);
  color: var(--app-text);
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
@media (max-width: 960px) {
  .overlay-rack {
    max-width: calc(100vw - 24px);
    left: 12px;
    bottom: 80px;
  }
}
</style>
