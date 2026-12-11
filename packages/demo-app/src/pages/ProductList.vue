<template>
  <!-- @description 商品与库存管理：展示全店数码商品的售价、库存与 7 日销量，支持按关键词/类目/库存告急筛选，并可在旁边打开改价补货浮层 -->
  <div class="page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 商品库</div>
        <h1>商品与库存管理</h1>
        <p class="sub">点击任意商品的「改价补货」，可在屏幕旁打开独立子 MCP 浮层边看边改。</p>
      </div>
      <div class="filters">
        <el-input v-model="keyword" size="small" placeholder="搜索商品名 / SKU" clearable style="width: 190px" />
        <el-checkbox v-model="onlyLowStock" size="small">仅看库存告急</el-checkbox>
      </div>
    </header>

    <el-table :data="filtered" border>
      <el-table-column prop="name" label="商品名称" min-width="200" />
      <el-table-column prop="sku" label="SKU" width="115" />
      <el-table-column prop="category" label="类目" width="105" />
      <el-table-column label="售价" width="95">
        <template #default="{ row }">¥{{ row.price }}</template>
      </el-table-column>
      <el-table-column label="库存" width="100">
        <template #default="{ row }">
          <span :class="{ hot: row.stock <= 15 }">{{ row.stock }} 件</span>
        </template>
      </el-table-column>
      <el-table-column prop="sales7d" label="7 日销量" width="95" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === '库存告急' ? 'danger' : 'success'" size="small">{{ row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="120">
        <template #default="{ row }">
          <el-button
            size="small"
            link
            type="primary"
            @click="openChildOverlay({ kind: 'sku-adjust', preset: { productName: row.name, sku: row.sku, price: row.price, stock: row.stock, discountTag: row.discountTag || '热销推荐' } })"
          >
            改价补货
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { loadProducts } from '../data/retailData'
import { reportData } from '../utils/httpClient'
import {
  closeOverlay,
  domainMutationVersion,
  listOverlays,
  openOverlay,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import type { UpgradeMode } from '../stores/uiMode'

const products = ref(loadProducts())
const keyword = ref('')
const onlyLowStock = ref(false)

const filtered = computed(() =>
  products.value.filter((p) => {
    if (onlyLowStock.value && p.stock > 15) return false
    const kw = keyword.value.trim().toLowerCase()
    if (kw && !p.name.toLowerCase().includes(kw) && !p.sku.toLowerCase().includes(kw)) return false
    return true
  }),
)

function reportSnapshot(): void {
  reportData('product-list', { count: filtered.value.length, products: filtered.value })
}

watch(domainMutationVersion, () => {
  products.value = loadProducts()
  reportSnapshot()
})

/** 按关键词或是否仅看库存告急筛选商品列表 */
function filterProducts(options: { keyword?: string; onlyLowStock?: boolean } = {}) {
  if (typeof options.keyword === 'string') keyword.value = options.keyword
  if (typeof options.onlyLowStock === 'boolean') onlyLowStock.value = options.onlyLowStock
  reportSnapshot()
  return { count: filtered.value.length, products: filtered.value }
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
  filterProducts,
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
.hot {
  font-family: var(--app-font-mono);
  font-weight: 600;
  color: var(--app-danger);
}
</style>
