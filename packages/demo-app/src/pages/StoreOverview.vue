<template>
  <!-- @description 店铺经营总览（展示扁平化）：默认包含 6 大经营板块（核心成交指标、近7日趋势、差评预警、库存告急清单、渠道流量、店铺动态）；支持 AI 按需隐藏无关模块、裁剪商品列、打开改价补货与客诉补偿浮层 -->
  <div class="overview-page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 经营总览</div>
        <h1>店铺经营大盘与异常预警</h1>
        <p class="sub">
          默认展示 6 大完整经营板块；在颠覆升级模式下，随时对助手说「我只看差评预警和库存告急」即可动态去噪聚焦。
        </p>
      </div>
      <div class="head-actions">
        <el-button v-if="isFiltered" type="primary" plain size="small" @click="resetView()">
          恢复全部 6 个板块
        </el-button>
        <el-button size="small" @click="onResetData">重置演示数据</el-button>
      </div>
    </header>

    <div v-if="isFiltered" class="focus-bar">
      <span class="focus-badge">AI 聚焦视图</span>
      <span class="focus-text">{{ focusDescription }}</span>
      <button type="button" class="focus-reset" @click="resetView()">恢复完整大盘</button>
    </div>

    <div class="modules">
      <!-- 1. 核心经营指标 -->
      <section v-if="showModule('kpi')" class="mod mod-wide">
        <div class="mod-head">
          <h2>今日核心经营指标</h2>
          <span class="mod-tag">实时</span>
        </div>
        <div class="kpi-grid">
          <div class="kpi">
            <span class="kpi-label">今日成交额 (GMV)</span>
            <strong class="kpi-val">¥128,460</strong>
            <span class="kpi-sub">较昨日 +16.8%</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">支付订单数</span>
            <strong class="kpi-val">312</strong>
            <span class="kpi-sub">客单价 ¥411</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">近 7 日退款率</span>
            <strong class="kpi-val warn">2.8%</strong>
            <span class="kpi-sub">3 笔异常订单待跟进</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">库存告急商品</span>
            <strong class="kpi-val danger">{{ lowStockCount }} 款</strong>
            <span class="kpi-sub">剩余 ≤ 15 件，建议立即补货</span>
          </div>
        </div>
      </section>

      <!-- 2. 近 7 日趋势 -->
      <section v-if="showModule('trend')" class="mod">
        <div class="mod-head">
          <h2>近 7 日成交订单趋势</h2>
          <span class="mod-tag">单/日</span>
        </div>
        <div class="bars">
          <div v-for="pt in trendPoints" :key="pt.day" class="bar-col">
            <div class="bar-track">
              <div class="bar-fill" :style="{ height: `${Math.round((pt.orders / 360) * 100)}%` }">
                <span>{{ pt.orders }}</span>
              </div>
            </div>
            <span class="bar-label">{{ pt.day }}</span>
          </div>
        </div>
      </section>

      <!-- 3. 差评预警 -->
      <section v-if="showModule('reviews')" class="mod">
        <div class="mod-head">
          <h2>差评与客诉预警</h2>
          <span class="mod-tag danger">{{ reviewAlerts.length }} 条待处理</span>
        </div>
        <div class="review-list">
          <div v-for="item in reviewAlerts" :key="item.orderId" class="review-item">
            <div class="review-top">
              <span class="vip">{{ item.vipLevel }}</span>
              <strong>{{ item.customerName }}</strong>
              <span class="oid">{{ item.orderId }}</span>
              <span class="time">{{ item.time }}</span>
            </div>
            <p class="review-msg">{{ item.product }}：{{ item.content }}</p>
            <div v-if="upgradeMode === 'disruptive'" class="review-foot">
              <button
                type="button"
                class="mini-link"
                @click="openChildOverlay({ kind: 'refund-care', preset: { customerName: item.customerName, orderId: item.orderId, vipLevel: item.vipLevel, couponAmount: item.vipLevel === '黑金 VIP' ? 100 : 50 } })"
              >
                在旁边打开售后补偿浮层 →
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 库存告急与商品表现大表（7 列，支持 AI 动态裁剪） -->
      <section v-if="showModule('stock')" class="mod mod-wide">
        <div class="mod-head">
          <h2>商品库存与销量清单（{{ visibleProducts.length }} / {{ products.length }} 款）</h2>
          <span class="mod-tag">显示 {{ visibleColumns.length }} / 7 列</span>
        </div>
        <el-table :data="visibleProducts" border size="small">
          <el-table-column v-if="hasCol('name')" prop="name" label="商品名称" min-width="180" />
          <el-table-column v-if="hasCol('sku')" prop="sku" label="SKU" width="110" />
          <el-table-column v-if="hasCol('category')" prop="category" label="类目" width="100" />
          <el-table-column v-if="hasCol('price')" label="售价" width="95">
            <template #default="{ row }">¥{{ row.price }}</template>
          </el-table-column>
          <el-table-column v-if="hasCol('stock')" label="剩余库存" width="105">
            <template #default="{ row }">
              <span :class="{ 'stock-hot': row.stock <= 15 }">{{ row.stock }} 件</span>
            </template>
          </el-table-column>
          <el-table-column v-if="hasCol('sales7d')" prop="sales7d" label="近 7 日销量" width="105" />
          <el-table-column v-if="hasCol('status')" label="状态" width="105">
            <template #default="{ row }">
              <el-tag :type="row.status === '库存告急' ? 'danger' : 'success'" size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </section>

      <!-- 5. 渠道流量占比 -->
      <section v-if="showModule('channels')" class="mod">
        <div class="mod-head">
          <h2>各渠道成交占比</h2>
          <span class="mod-tag">今日</span>
        </div>
        <div class="ch-list">
          <div v-for="ch in channels" :key="ch.name" class="ch-row">
            <div class="ch-meta">
              <span>{{ ch.name }}</span>
              <span class="mono">{{ ch.percent }}%</span>
            </div>
            <div class="ch-track">
              <div class="ch-fill" :style="{ width: `${ch.percent}%` }"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 6. 近期店铺动态 -->
      <section v-if="showModule('activities')" class="mod">
        <div class="mod-head">
          <h2>近期店铺动态</h2>
          <span class="mod-tag">24h</span>
        </div>
        <div class="act-list">
          <div v-for="act in recentActs" :key="act.time" class="act-row">
            <span class="mono">{{ act.time }}</span>
            <span>{{ act.text }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { loadProducts, resetRetailData } from '../data/retailData'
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
import { upgradeMode, type UpgradeMode } from '../stores/uiMode'
import { openThemeCustomizer, setTheme, type ThemeState } from '../stores/themeStore'

export type OverviewModuleId = 'kpi' | 'trend' | 'reviews' | 'stock' | 'channels' | 'activities'
export type StockColumnId = 'name' | 'sku' | 'category' | 'price' | 'stock' | 'sales7d' | 'status'

const ALL_MODULES: OverviewModuleId[] = ['kpi', 'trend', 'reviews', 'stock', 'channels', 'activities']
const ALL_COLUMNS: StockColumnId[] = ['name', 'sku', 'category', 'price', 'stock', 'sales7d', 'status']
const MODULE_LABELS: Record<OverviewModuleId, string> = {
  kpi: '核心指标',
  trend: '7日趋势',
  reviews: '差评预警',
  stock: '库存告急清单',
  channels: '渠道流量',
  activities: '店铺动态',
}

const products = ref(loadProducts())
const focusedModules = ref<OverviewModuleId[]>([])
const visibleColumns = ref<StockColumnId[]>([...ALL_COLUMNS])
const onlyLowStock = ref(false)

watch(domainMutationVersion, () => {
  products.value = loadProducts()
  reportSnapshot()
})

const lowStockCount = computed(() => products.value.filter((p) => p.stock <= 15).length)
const visibleProducts = computed(() =>
  onlyLowStock.value ? products.value.filter((p) => p.stock <= 15) : products.value,
)
const showModule = (id: OverviewModuleId) =>
  focusedModules.value.length === 0 || focusedModules.value.includes(id)
const hasCol = (id: StockColumnId) => visibleColumns.value.includes(id)
const isFiltered = computed(
  () => focusedModules.value.length > 0 || visibleColumns.value.length < ALL_COLUMNS.length || onlyLowStock.value,
)

const focusDescription = computed(() => {
  const parts: string[] = []
  if (focusedModules.value.length > 0) {
    parts.push(`仅展示：${focusedModules.value.map((m) => MODULE_LABELS[m]).join(' · ')}（${focusedModules.value.length}/6）`)
  }
  if (onlyLowStock.value) parts.push('仅看库存告急商品')
  if (visibleColumns.value.length < ALL_COLUMNS.length) parts.push(`精简至 ${visibleColumns.value.length} 列`)
  return parts.join(' ｜ ')
})

const trendPoints = [
  { day: '周一', orders: 210 },
  { day: '周二', orders: 245 },
  { day: '周三', orders: 228 },
  { day: '周四', orders: 276 },
  { day: '周五', orders: 318 },
  { day: '周六', orders: 342 },
  { day: '今日', orders: 312 },
]

const reviewAlerts = [
  {
    customerName: '林知夏',
    vipLevel: '黑金 VIP',
    orderId: 'ORD-2026-8842',
    product: '星河降噪耳机 Pro',
    time: '15 分钟前',
    content: '快递卡在杭州中转站 3 天不动了，急着用，麻烦尽快处理！',
  },
  {
    customerName: '陈默',
    vipLevel: '黄金会员',
    orderId: 'ORD-2026-8839',
    product: '极光三模机械键盘',
    time: '1 小时前',
    content: '收到发现少了一颗备用键帽，已发起退款申请。',
  },
  {
    customerName: '苏念',
    vipLevel: '普通会员',
    orderId: 'ORD-2026-8831',
    product: '磁吸快充移动电源',
    time: '2 小时前',
    content: '物流卡滞超过 52 小时还未派送。',
  },
]

const channels = [
  { name: '微信小程序商城', percent: 44 },
  { name: '直播间专场', percent: 31 },
  { name: '站内搜索推荐', percent: 17 },
  { name: '老客复购社群', percent: 8 },
]

const recentActs = [
  { time: '16:10', text: '星河降噪耳机 Pro 库存降至 12 件，触发低库存预警' },
  { time: '14:30', text: '开学季键鼠满减专场已核销 184 张优惠券' },
  { time: '11:20', text: '新品 4K 便携护眼副屏补货入库 50 台' },
]

function reportSnapshot(): void {
  reportData('store-overview', {
    gmvToday: 128460,
    ordersToday: 312,
    lowStockProducts: products.value.filter((p) => p.stock <= 15),
    reviewAlerts,
    focusedModules: focusedModules.value.length ? focusedModules.value : ALL_MODULES,
  })
}

function onResetData(): void {
  resetRetailData()
  products.value = loadProducts()
  resetView()
  ElMessage.info('已重置店铺演示数据')
}

// ===== 暴露给 AI 助手的方法 =====

/** 只聚焦展示指定的经营板块（kpi / trend / reviews / stock / channels / activities），隐藏其余无关模块 */
function focusModules(modules: OverviewModuleId[]) {
  const valid = modules.filter((m): m is OverviewModuleId => ALL_MODULES.includes(m))
  focusedModules.value = valid
  reportSnapshot()
  return { focused: valid, hiddenCount: ALL_MODULES.length - valid.length }
}

/** 聚焦库存告急商品，并可裁剪表格列（name / sku / category / price / stock / sales7d / status） */
function focusLowStock(options: { columns?: StockColumnId[] } = {}) {
  focusedModules.value = ['stock']
  onlyLowStock.value = true
  if (options.columns?.length) {
    const validCols = options.columns.filter((c): c is StockColumnId => ALL_COLUMNS.includes(c))
    if (validCols.length) visibleColumns.value = validCols
  }
  reportSnapshot()
  return { count: visibleProducts.value.length, products: visibleProducts.value }
}

/** 恢复完整 6 大经营板块与全部列 */
function resetView() {
  focusedModules.value = []
  visibleColumns.value = [...ALL_COLUMNS]
  onlyLowStock.value = false
  reportSnapshot()
  return { restored: true }
}

/** 刷新并上报当前经营总览数据 */
function refresh() {
  products.value = loadProducts()
  reportSnapshot()
  return { lowStockCount: lowStockCount.value, reviewAlertsCount: reviewAlerts.length }
}

/** 打开子 MCP 浮层（sku-adjust 商品改价补货 / refund-care 客诉退款补偿） */
function openChildOverlay(input: OpenOverlayInput) {
  return openOverlay(input)
}

/** 更新指定子 MCP 浮层（不传 instanceId 时默认作用于当前焦点浮层） */
function updateChildOverlay(instanceId: string | undefined, patch: Record<string, unknown>) {
  return updateOverlay(instanceId, patch)
}

/** 关闭指定子 MCP 浮层 */
function closeChildOverlay(instanceId?: string) {
  return closeOverlay(instanceId)
}

/** 列出当前所有活着的浮层子 MCP 与注意力焦点 */
function listChildOverlays() {
  return listOverlays()
}

/** Shell Ambient MCP：切换温和升级（gentle，左菜单）或颠覆升级（disruptive，无菜单） */
function setLayoutMode(mode: UpgradeMode) {
  return switchLayoutMode(mode)
}

defineExpose({
  focusModules,
  focusLowStock,
  resetView,
  refresh,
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
.overview-page {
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
.head-actions {
  display: flex;
  gap: 8px;
}
.focus-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(37, 99, 235, 0.08);
  border: 1px solid rgba(37, 99, 235, 0.25);
  font-size: 12.5px;
  color: #1e3a8a;
}
.focus-badge {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--app-primary);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}
.focus-reset {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: var(--app-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.modules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.mod {
  padding: 20px 22px;
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
}
.mod-wide {
  grid-column: 1 / -1;
}
.mod-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.mod-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
}
.mod-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
  font-size: 11px;
  color: var(--app-text-muted);
}
.mod-tag.danger {
  background: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.kpi {
  padding: 14px 16px;
  border-radius: var(--app-radius);
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.kpi-label {
  font-size: 12px;
  color: var(--app-text-secondary);
}
.kpi-val {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.kpi-val.warn {
  color: var(--app-warning);
}
.kpi-val.danger {
  color: var(--app-danger);
}
.kpi-sub {
  font-size: 11.5px;
  color: var(--app-text-muted);
}
.bars {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}
.bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.bar-track {
  width: 100%;
  height: 116px;
  display: flex;
  align-items: flex-end;
  padding: 4px;
  border-radius: 10px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
}
.bar-fill {
  width: 100%;
  border-radius: 7px;
  background: linear-gradient(180deg, #3b82f6 0%, #2563eb 100%);
  display: flex;
  justify-content: center;
  padding-top: 4px;
  font-family: var(--app-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  color: #fff;
}
.bar-label {
  font-size: 11px;
  color: var(--app-text-muted);
}
.review-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.review-item {
  padding: 10px 12px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
}
.review-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  margin-bottom: 4px;
}
.vip {
  padding: 1px 6px;
  border-radius: 5px;
  background: #fef3c7;
  color: #92400e;
  font-size: 10.5px;
  font-weight: 600;
}
.oid,
.time,
.mono {
  font-family: var(--app-font-mono);
  color: var(--app-text-muted);
  font-size: 11px;
}
.time {
  margin-left: auto;
}
.review-msg {
  margin: 0;
  font-size: 12.5px;
  color: var(--app-text-secondary);
}
.review-foot {
  margin-top: 6px;
}
.mini-link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--app-primary);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.mini-link:hover {
  text-decoration: underline;
}
.stock-hot {
  font-family: var(--app-font-mono);
  font-weight: 600;
  color: var(--app-danger);
}
.ch-list,
.act-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ch-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  margin-bottom: 5px;
}
.ch-track {
  height: 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  overflow: hidden;
}
.ch-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--app-primary);
}
.act-row {
  display: flex;
  gap: 10px;
  font-size: 12.5px;
  color: var(--app-text-secondary);
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--app-surface-subtle);
}
@media (max-width: 900px) {
  .modules,
  .kpi-grid {
    grid-template-columns: 1fr;
  }
}
</style>
