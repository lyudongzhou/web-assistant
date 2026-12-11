<template>
  <!-- @description 订单与售后管理：查看客户订单、会员等级与物流异常状态（如林知夏卡滞 72h 订单），支持按客户/状态筛选，并可在旁打开售后补偿浮层 -->
  <div class="page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 订单与售后</div>
        <h1>订单履约与异常追踪</h1>
        <p class="sub">业务规则：物流卡滞超 48h，黑金 VIP 补偿 ¥100 券、黄金会员 ¥50、普通会员 ¥20。</p>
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
          <el-button
            size="small"
            link
            type="primary"
            @click="openChildOverlay({ kind: 'refund-care', preset: { customerName: row.customerName, orderId: row.id, vipLevel: row.vipLevel, couponAmount: row.vipLevel === '黑金 VIP' ? 100 : row.vipLevel === '黄金会员' ? 50 : 20 } })"
          >
            售后补偿
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadOrders } from '../data/retailData'
import { reportData } from '../utils/httpClient'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import type { UpgradeMode } from '../stores/uiMode'

const orders = ref(loadOrders())
const keyword = ref('')
const onlyAbnormal = ref(false)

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

/** 按客户姓名/订单号/是否仅看异常筛选订单列表 */
function filterOrders(options: { keyword?: string; onlyAbnormal?: boolean } = {}) {
  if (typeof options.keyword === 'string') keyword.value = options.keyword
  if (typeof options.onlyAbnormal === 'boolean') onlyAbnormal.value = options.onlyAbnormal
  reportSnapshot()
  return { count: filtered.value.length, orders: filtered.value }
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
  openOverlay: openChildOverlay,
  updateOverlay: updateChildOverlay,
  closeOverlay: closeChildOverlay,
  listOverlays: listChildOverlays,
  setLayoutMode,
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
</style>
