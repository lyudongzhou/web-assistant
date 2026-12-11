<template>
  <!-- @description 订单与售后管理（Table + 原生 el-dialog）：查看客户订单、会员等级与物流异常；温和模式下弹出页面原生售后补偿弹窗，颠覆模式下支持并排独立浮层 -->
  <div class="page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 订单与售后</div>
        <h1>订单履约与异常追踪</h1>
        <p class="sub">
          业务规则：物流卡滞超 48h，黑金 VIP 补偿 ¥100 券、黄金会员 ¥50、普通会员 ¥20。
        </p>
      </div>
      <div class="filters">
        <el-input v-model="keyword" size="small" placeholder="搜客户名 / 订单号 / 商品" clearable style="width: 210px" />
        <el-checkbox v-model="onlyAbnormal" size="small">仅看异常订单</el-checkbox>
      </div>
    </header>

    <el-table :data="filtered" border>
      <el-table-column prop="id" label="订单号" width="150" />
      <el-table-column prop="customerName" label="客户" width="95" />
      <el-table-column label="会员等级" width="110">
        <template #default="{ row }">
          <el-tag :type="row.vipLevel === '黑金 VIP' ? 'warning' : 'info'" size="small">{{ row.vipLevel }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="productName" label="商品" min-width="180" />
      <el-table-column label="金额" width="90">
        <template #default="{ row }">¥{{ row.amount }}</template>
      </el-table-column>
      <el-table-column label="物流 / 售后状态" width="125">
        <template #default="{ row }">
          <el-tag :type="isAbnormal(row.logisticsStatus) ? 'danger' : 'success'" size="small">
            {{ row.logisticsStatus }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="city" label="收货城市" width="90" />
      <el-table-column label="操作" width="110">
        <template #default="{ row }">
          <el-button size="small" link type="primary" @click="onClickRefund(row)">
            售后补偿
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 温和升级模式：老项目页面自带的原生 el-dialog -->
    <el-dialog v-model="dialogOpen" title="客诉售后补偿工单" width="460px" destroy-on-close>
      <div v-if="dialogPrefillHint" class="ai-banner">
        <span class="ai-badge">AI 已预填</span>
        <span>{{ dialogPrefillHint }}</span>
      </div>
      <el-form label-position="top" size="small">
        <div class="row-2">
          <el-form-item label="客户姓名">
            <el-input v-model="refundForm.customerName" />
          </el-form-item>
          <el-form-item label="会员等级">
            <el-input v-model="refundForm.vipLevel" />
          </el-form-item>
        </div>
        <div class="row-2">
          <el-form-item label="关联订单号">
            <el-input v-model="refundForm.orderId" />
          </el-form-item>
          <el-form-item label="补偿券金额 (¥)">
            <el-input-number v-model="refundForm.couponAmount" :min="0" :max="2000" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="处理方案">
          <el-select v-model="refundForm.solution" style="width: 100%">
            <el-option label="加急补发 + 优惠券" value="加急补发 + 优惠券" />
            <el-option label="仅退款不退货" value="仅退款不退货" />
            <el-option label="退货退款 + 运费险" value="退货退款 + 运费险" />
          </el-select>
        </el-form-item>
        <el-form-item label="客服备注">
          <el-input v-model="refundForm.note" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" @click="submitRefundDialog">确认发出补偿</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { loadOrders, type RetailOrder } from '../data/retailData'
import { reportData } from '../utils/httpClient'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import { upgradeMode, type UpgradeMode } from '../stores/uiMode'
import { openThemeCustomizer, setTheme, type ThemeState } from '../stores/themeStore'

export interface RefundDialogPreset {
  customerName?: string
  orderId?: string
  vipLevel?: string
  solution?: '加急补发 + 优惠券' | '仅退款不退货' | '退货退款 + 运费险'
  couponAmount?: number
  note?: string
}

const orders = ref(loadOrders())
const keyword = ref('')
const onlyAbnormal = ref(false)
const dialogOpen = ref(false)
const dialogPrefillHint = ref('')

const refundForm = reactive({
  customerName: '林知夏',
  orderId: 'ORD-2026-8842',
  vipLevel: '黑金 VIP',
  solution: '加急补发 + 优惠券' as '加急补发 + 优惠券' | '仅退款不退货' | '退货退款 + 运费险',
  couponAmount: 100,
  note: '物流卡滞超 48h，按黑金 VIP 规则优先补偿',
})

function isAbnormal(status: string): boolean {
  return status.includes('卡滞') || status.includes('退款')
}

const filtered = computed(() =>
  orders.value.filter((o) => {
    if (onlyAbnormal.value && !isAbnormal(o.logisticsStatus)) return false
    const kw = keyword.value.trim().toLowerCase()
    if (
      kw &&
      !o.customerName.toLowerCase().includes(kw) &&
      !o.id.toLowerCase().includes(kw) &&
      !o.productName.toLowerCase().includes(kw)
    ) {
      return false
    }
    return true
  }),
)

function reportSnapshot(): void {
  reportData('store-orders', { count: filtered.value.length, orders: filtered.value })
}

function onClickRefund(row: RetailOrder): void {
  const couponAmount = row.vipLevel === '黑金 VIP' ? 100 : row.vipLevel === '黄金会员' ? 50 : 20
  if (upgradeMode.value === 'gentle') {
    dialogPrefillHint.value = ''
    Object.assign(refundForm, {
      customerName: row.customerName,
      orderId: row.id,
      vipLevel: row.vipLevel,
      solution: '加急补发 + 优惠券',
      couponAmount,
      note: `${row.logisticsStatus}，按${row.vipLevel}政策补偿`,
    })
    dialogOpen.value = true
  } else {
    openOverlay({
      kind: 'refund-care',
      preset: {
        customerName: row.customerName,
        orderId: row.id,
        vipLevel: row.vipLevel,
        couponAmount,
      },
    })
  }
}

// 写操作：不放进 defineExpose，涉及资金由人工确认
function submitRefundDialog(): void {
  dialogOpen.value = false
  dialogPrefillHint.value = ''
  ElMessage.success(`已向「${refundForm.customerName}」发出 ${refundForm.solution}（补偿 ¥${refundForm.couponAmount}）`)
  reportData('order-refund-dialog-saved', { ...refundForm })
}

/** 按客户姓名/订单号/是否仅看异常筛选订单列表 */
function filterOrders(options: { keyword?: string; onlyAbnormal?: boolean } = {}) {
  if (typeof options.keyword === 'string') keyword.value = options.keyword
  if (typeof options.onlyAbnormal === 'boolean') onlyAbnormal.value = options.onlyAbnormal
  reportSnapshot()
  return { count: filtered.value.length, orders: filtered.value }
}

/** 打开页面原生的「售后补偿」el-dialog 并预填（温和升级模式首选，不代点提交） */
function openRefundDialog(preset: RefundDialogPreset = {}) {
  Object.assign(refundForm, {
    customerName: preset.customerName ?? '林知夏',
    orderId: preset.orderId ?? 'ORD-2026-8842',
    vipLevel: preset.vipLevel ?? '黑金 VIP',
    solution: preset.solution ?? '加急补发 + 优惠券',
    couponAmount: preset.couponAmount ?? 100,
    note: preset.note ?? '物流卡滞超 48h，按会员政策优先补偿',
  })
  dialogPrefillHint.value = '已打开页面原生售后补偿弹窗并预填金额，请核对后点击「确认发出补偿」。'
  dialogOpen.value = true
  return { ui: 'order-refund-dialog', open: true, form: { ...refundForm } }
}

function openChildOverlay(input: OpenOverlayInput) {
  return openOverlay(input)
}
function updateChildOverlay(instanceId: string | undefined, patch: Record<string, unknown>) {
  return updateOverlay(instanceId, patch)
}
function closeChildOverlay(instanceId?: string) {
  return closeOverlay(instanceId)
}
function listChildOverlays() {
  return listOverlays()
}
function setLayoutMode(mode: UpgradeMode) {
  return switchLayoutMode(mode)
}

defineExpose({
  filterOrders,
  openRefundDialog,
  openOverlay: openChildOverlay,
  updateOverlay: updateChildOverlay,
  closeOverlay: closeChildOverlay,
  listOverlays: listChildOverlays,
  setLayoutMode,
  /** Shell MCP 换肤：切换 Dock 与浮层的主题预设、浮层独立皮肤、圆角或宽度 */
  setTheme: (patch: Partial<ThemeState> & { reset?: boolean }) => setTheme(patch),
  /** 打开或关闭右上角外观定制面板 */
  openThemeCustomizer: (open?: boolean) => openThemeCustomizer(open),
})

onMounted(() => reportSnapshot())
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.eyebrow {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-primary);
  margin-bottom: 4px;
}
.head h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.025em;
}
.sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--app-text-secondary);
}
.filters {
  display: flex;
  align-items: center;
  gap: 12px;
}
.ai-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--app-radius-sm);
  background: rgba(37, 99, 235, 0.08);
  border: 1px solid rgba(37, 99, 235, 0.24);
  color: #1e3a8a;
  font-size: 12px;
  margin-bottom: 14px;
}
.ai-badge {
  flex: 0 0 auto;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--app-primary);
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
}
.row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
</style>
