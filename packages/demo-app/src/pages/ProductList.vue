<template>
  <!-- @description 商品与库存管理（Table + 原生 el-dialog）：展示商品售价、库存与销量；温和模式下点击或由 AI 调用 openEditDialog 弹出原生 el-dialog，颠覆模式下支持并发子 MCP 浮层 -->
  <div class="page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 商品库</div>
        <h1>商品与库存管理</h1>
        <p class="sub">
          {{
            upgradeMode === 'gentle'
              ? '温和升级模式：点击「改价补货」弹出页面原生弹窗（一次一个，老项目零解套）。'
              : '颠覆升级模式：点击「改价补货」以独立子 MCP 浮层打开，可同时并排改多款商品。'
          }}
        </p>
      </div>
      <div class="filters">
        <el-input v-model="keyword" size="small" placeholder="搜索商品名 / SKU" clearable style="width: 190px" />
        <el-checkbox v-model="onlyLowStock" size="small">仅看库存告急</el-checkbox>
      </div>
    </header>

    <el-alert
      v-if="lastRestockNotice"
      :title="lastRestockNotice"
      type="success"
      show-icon
      closable
      @close="lastRestockNotice = ''"
    />

    <el-table :data="filtered" border>
      <el-table-column label="商品名称" min-width="240">
        <template #default="{ row }">
          <div class="prod-cell">
            <img v-if="row.image" :src="row.image" :alt="row.name" class="prod-thumb" loading="lazy" />
            <div class="prod-meta">
              <span class="prod-name">{{ row.name }}</span>
              <span v-if="row.discountTag" class="prod-tag">{{ row.discountTag }}</span>
            </div>
          </div>
        </template>
      </el-table-column>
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
          <el-button size="small" link type="primary" @click="onClickAdjust(row)">
            改价补货
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 温和升级模式：老项目页面自带的原生 el-dialog -->
    <el-dialog v-model="dialogOpen" title="商品改价与补货" width="min(440px, 92vw)" destroy-on-close>
      <div v-if="dialogPrefillHint" class="ai-banner">
        <span class="ai-badge">AI 已预填</span>
        <span>{{ dialogPrefillHint }}</span>
      </div>
      <el-form label-position="top" size="small">
        <el-form-item label="商品名称">
          <el-input v-model="editForm.productName" />
        </el-form-item>
        <div class="row-2">
          <el-form-item label="售价 (¥)">
            <el-input-number v-model="editForm.price" :min="1" :max="99999" style="width: 100%" />
          </el-form-item>
          <el-form-item label="库存 (件)">
            <el-input-number v-model="editForm.stock" :min="0" :max="99999" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="营销标签">
          <el-input v-model="editForm.discountTag" placeholder="如：大促直降 / 现货速发" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" @click="saveDialogEdit">确认生效</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { loadProducts, saveProducts, type RetailProduct } from '../data/retailData'
import { reportData } from '../utils/httpClient'
import {
  domainMutationVersion,
  notifyDomainMutated,
  openOverlay,
} from '../mcp/overlayStore'
import { upgradeMode } from '../stores/uiMode'

export interface ProductEditPreset {
  productName?: string
  sku?: string
  price?: number
  stock?: number
  discountTag?: string
}

const products = ref(loadProducts())
const keyword = ref('')
const onlyLowStock = ref(false)
const dialogOpen = ref(false)
const dialogPrefillHint = ref('')

const editForm = reactive({
  sku: '',
  productName: '',
  price: 899,
  stock: 200,
  discountTag: '热销推荐',
})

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

function onClickAdjust(row: RetailProduct): void {
  if (upgradeMode.value === 'gentle') {
    dialogPrefillHint.value = ''
    Object.assign(editForm, {
      sku: row.sku,
      productName: row.name,
      price: row.price,
      stock: row.stock,
      discountTag: row.discountTag || '热销推荐',
    })
    dialogOpen.value = true
  } else {
    openOverlay({
      kind: 'sku-adjust',
      preset: {
        productName: row.name,
        sku: row.sku,
        price: row.price,
        stock: row.stock,
        discountTag: row.discountTag || '热销推荐',
      },
    })
  }
}

// 写操作：不放进 defineExpose，永远由用户点确认
function saveDialogEdit(): void {
  const list = loadProducts()
  const hit = list.find(
    (p) =>
      (editForm.sku && p.sku === editForm.sku) ||
      p.name.includes(editForm.productName) ||
      editForm.productName.includes(p.name),
  )
  if (hit) {
    hit.price = editForm.price
    hit.stock = editForm.stock
    hit.status = editForm.stock <= 15 ? '库存告急' : '正常在售'
    hit.discountTag = editForm.discountTag
    saveProducts(list)
  }
  products.value = loadProducts()
  dialogOpen.value = false
  dialogPrefillHint.value = ''
  notifyDomainMutated()
  ElMessage.success(`已更新「${editForm.productName}」：¥${editForm.price} / 库存 ${editForm.stock} 件`)
  reportData('product-dialog-saved', { ...editForm })
  reportSnapshot()
}

/** 按关键词或是否仅看库存告急筛选商品列表 */
function filterProducts(options: { keyword?: string; onlyLowStock?: boolean } = {}) {
  if (typeof options.keyword === 'string') keyword.value = options.keyword
  if (typeof options.onlyLowStock === 'boolean') onlyLowStock.value = options.onlyLowStock
  reportSnapshot()
  return { count: filtered.value.length, products: filtered.value }
}

/** 打开页面原生的「改价补货」el-dialog 并预填参数（温和升级模式首选，不代点保存） */
function openEditDialog(preset: ProductEditPreset = {}) {
  const name = preset.productName ?? '星河降噪耳机 Pro'
  const hit = products.value.find((p) => p.sku === preset.sku || p.name.includes(name) || name.includes(p.name))
  Object.assign(editForm, {
    sku: preset.sku ?? hit?.sku ?? 'SKU-HP-01',
    productName: hit?.name ?? name,
    price: preset.price ?? hit?.price ?? 899,
    stock: preset.stock ?? hit?.stock ?? 500,
    discountTag: preset.discountTag ?? hit?.discountTag ?? '大促直降',
  })
  dialogPrefillHint.value = '已打开页面原生弹窗并预填改价补货参数，请核对后点击「确认生效」。'
  dialogOpen.value = true
  return { ui: 'product-edit-dialog', open: true, form: { ...editForm } }
}

export interface BatchRestockOptions {
  /** 指定要补货的商品列表；不传时自动针对所有库存告急商品（stock <= 15）执行补货 */
  items?: Array<{ sku?: string; productName?: string; targetStock: number }>
  /** 当未传 items 时，所有库存告急商品统一补货到的目标库存（默认 200） */
  targetStock?: number
}

const lastRestockNotice = ref('')

function batchRestock(options: BatchRestockOptions = {}) {
  const list = loadProducts()
  const changes: Array<{ sku: string; name: string; beforeStock: number; afterStock: number }> = []

  const applyStock = (hit: RetailProduct, target: number) => {
    const beforeStock = hit.stock
    hit.stock = target
    hit.status = target <= 15 ? '库存告急' : '正常在售'
    changes.push({ sku: hit.sku, name: hit.name, beforeStock, afterStock: target })
  }

  if (options.items?.length) {
    for (const item of options.items) {
      const target = Math.max(0, Number(item.targetStock) || 200)
      const hit = list.find(
        (p) =>
          (item.sku && p.sku.toLowerCase() === item.sku.toLowerCase()) ||
          (item.productName && (p.name.includes(item.productName) || item.productName.includes(p.name))),
      )
      if (!hit) continue
      applyStock(hit, target)
    }
  } else {
    const target = Math.max(0, Number(options.targetStock) || 200)
    for (const p of list) {
      if (p.stock <= 15 || p.status === '库存告急') {
        applyStock(p, target)
      }
    }
  }

  if (changes.length) {
    saveProducts(list)
    notifyDomainMutated()
  }
  products.value = loadProducts()
  reportSnapshot()
  lastRestockNotice.value = changes.length
    ? `已自动完成 ${changes.length} 款商品批量补货：${changes.map((c) => `${c.name}（${c.beforeStock} → ${c.afterStock}）`).join('、')}`
    : '当前没有需要补货的库存告急商品。'
  if (changes.length) {
    ElMessage.success(`已自动批量补货 ${changes.length} 款商品`)
  }
  return { updatedCount: changes.length, changes }
}

defineExpose({
  /** 按关键词或库存状态筛选商品列表 @wa-policy read */
  filterProducts,
  /** 批量自动补货（不改价）：可直接对缺货或指定商品补货并立即生效，无需弹窗逐个确认 @wa-policy batch-auto */
  batchRestock,
  /** 打开商品改价补货弹窗并预填参数（涉及改价须人工确认） @wa-policy confirm */
  openEditDialog,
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
.prod-cell {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 2px 0;
}
.prod-thumb {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  object-fit: cover;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #f8fafc;
  flex: 0 0 auto;
  transition: transform 0.22s var(--app-ease), box-shadow 0.22s ease;
}
.prod-cell:hover .prod-thumb {
  transform: scale(1.08);
  box-shadow: 0 6px 14px -4px rgba(15, 23, 42, 0.16);
}
.prod-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
}
.prod-name {
  font-weight: 600;
  color: var(--app-text);
  line-height: 1.35;
}
.prod-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(37, 99, 235, 0.09);
  color: var(--app-primary);
  font-size: 10.5px;
  font-weight: 600;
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
