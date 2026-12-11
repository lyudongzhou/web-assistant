<template>
  <!-- @description 工作台：展示用户总数、订单数、成交额等指标卡与近 7 日趋势，支持按关键词高亮指标、刷新数据 -->
  <div>
    <PageHeader title="工作台" description="只读聚合指标：打开页面即通过 apiBus.report() 显式上报给 AI 助手">
      <template #actions>
        <el-button size="small" :loading="loading" @click="refresh()">刷新数据</el-button>
        <el-button size="small" link type="danger" @click="load('500')">模拟接口失败</el-button>
      </template>
    </PageHeader>

    <CapabilityBadge
      :items="['观测面 report', 'call_page_method', 'emit 通知面']"
      hint="指标数据在页面 onMounted 后显式上报；expose 的 refresh() 供 agent 兜底重取"
    />

    <PageState :loading="loading" :error="error" :empty="false" @retry="load()">
      <section class="cards">
        <button
          v-for="card in visibleStats"
          :key="card.key"
          type="button"
          class="metric-card"
          :class="{ highlight: matched, clickable: Boolean(STAT_TARGETS[card.key]) }"
          @click="onStatClick(card.key)"
        >
          <div class="metric-top">
            <span class="label">{{ card.label }}</span>
            <span v-if="STAT_TARGETS[card.key]" class="metric-arrow">进入 →</span>
          </div>
          <div class="value">{{ card.value }}</div>
          <div class="metric-bar" aria-hidden="true">
            <span class="metric-bar-fill"></span>
          </div>
        </button>
      </section>

      <el-card class="trend" shadow="never">
        <template #header>
          <div class="trend-head">
            <div>
              <span class="trend-title">近 7 日业务趋势</span>
              <span class="trend-sub">订单量分布与成交额明细</span>
            </div>
            <span class="trend-time">更新于 {{ updatedAtText }}</span>
          </div>
        </template>

        <div v-if="trend.length" class="spark-bars" aria-label="近 7 日订单趋势图">
          <div v-for="item in trend" :key="item.date" class="spark-col">
            <div class="spark-track">
              <div
                class="spark-fill"
                :style="{ height: `${Math.max(14, Math.round((item.orders / maxOrders) * 100))}%` }"
              >
                <span class="spark-val">{{ item.orders }}</span>
              </div>
            </div>
            <span class="spark-date">{{ item.date.slice(5) }}</span>
          </div>
        </div>

        <el-table :data="trend" size="small">
          <el-table-column prop="date" label="日期" width="130" />
          <el-table-column prop="orders" label="订单数" width="110" />
          <el-table-column prop="gmv" label="成交额" />
        </el-table>
      </el-card>
    </PageState>
  </div>
</template>

<script setup lang="ts">
// 工作台 —— 演示「观测面：调用点显式上报」。
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import PageState from '../components/PageState.vue'
import CapabilityBadge from '../components/CapabilityBadge.vue'
import { getOverview } from '../api/dashboard'
import { reportData } from '../utils/httpClient'
import type { DashboardOverview, MockFail } from '../api/types'

const props = defineProps({
  /** 指标关键词（agent 通过 props 传入：只展示名字里含该词的指标卡） */
  keyword: { type: String, default: '' },
})

const emit = defineEmits(['stat-click'])

const router = useRouter()
const loading = ref(false)
const error = ref('')
const overview = ref<DashboardOverview | null>(null)

const trend = computed(() => overview.value?.trend ?? [])
const maxOrders = computed(() => Math.max(1, ...trend.value.map((t) => t.orders)))

/** 关键词本地态：props（控制面）与 agent 的 setKeyword() 都落到它上面 */
const localKeyword = ref(props.keyword)

const matched = computed(() => localKeyword.value.trim().length > 0)

const visibleStats = computed(() => {
  const stats = overview.value?.stats ?? []
  const keyword = localKeyword.value.trim().toLowerCase()
  if (!keyword) return stats
  const filtered = stats.filter((stat) => stat.label.toLowerCase().includes(keyword))
  return filtered.length ? filtered : stats
})

const updatedAtText = computed(() => {
  const at = overview.value?.updatedAt
  if (!at) return '—'
  return new Date(at).toLocaleTimeString('zh-CN', { hour12: false })
})

async function load(fail?: MockFail): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    overview.value = await getOverview({ fail })
  } catch (cause) {
    const message = (cause as Error).message
    error.value = message
    reportData('dashboard-error', { message, url: '/api/stats/overview' })
  } finally {
    loading.value = false
  }
}

/** 指标卡 → 目标页（点卡片与 agent 的 openStat 共用同一张表） */
const STAT_TARGETS: Record<string, string> = { users: 'UserList', orders: 'OrderList' }

/** 点击指标卡：emit 给宿主/agent（通知面），并按业务规则跳到对应列表页（老代码 router.push 原样） */
function onStatClick(key: string): void {
  emit('stat-click', { key })
  const name = STAT_TARGETS[key]
  if (name) void router.push({ name })
}

// —— agent 可调用（只读 / 视图操作 / 导航；本页没有写方法）——
/** agent 可调用（只读）：重新拉取指标并上报，返回指标条数 */
async function refresh(): Promise<number> {
  await load()
  return visibleStats.value.length
}

/** agent 可调用（视图操作）：设置指标关键词（等价于 agent 传 props.keyword），返回当前展示的指标卡 */
function setKeyword(keyword: string): { keyword: string; labels: string[] } {
  localKeyword.value = typeof keyword === 'string' ? keyword : ''
  return { keyword: localKeyword.value, labels: visibleStats.value.map((stat) => stat.label) }
}

/** agent 可调用（导航）：打开某张指标卡对应的列表页（等价于点指标卡），返回目标路由名 */
function openStat(key: string): { key: string; target: string; labels: string[] } {
  const target = STAT_TARGETS[key] ?? ''
  if (!target) throw new Error(`指标卡 ${key} 没有对应页面（可用：users / orders）`)
  onStatClick(key)
  return { key, target, labels: visibleStats.value.map((stat) => stat.label) }
}

defineExpose({ refresh, setKeyword, openStat })

watch(
  () => props.keyword,
  (next) => {
    if (next === undefined) return
    localKeyword.value = next
  },
)

onMounted(() => void load())
</script>

<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: var(--app-space-4);
  margin-bottom: var(--app-space-5);
}
.metric-card {
  position: relative;
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 20px 22px 18px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-xs);
  cursor: pointer;
  font: inherit;
  transition: transform 0.24s var(--app-ease), box-shadow 0.24s var(--app-ease), border-color 0.2s ease;
}
.metric-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--app-shadow);
  border-color: var(--app-border-strong);
}
.metric-card.highlight {
  border-color: var(--app-primary);
  box-shadow: 0 0 0 3px var(--app-primary-ring), var(--app-shadow);
}
.metric-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.label {
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text-secondary);
}
.metric-arrow {
  font-size: 11px;
  font-weight: 500;
  color: var(--app-primary);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.2s ease, transform 0.2s var(--app-ease);
}
.metric-card.clickable:hover .metric-arrow {
  opacity: 1;
  transform: translateX(0);
}
.value {
  margin-top: 10px;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  color: var(--app-text);
}
.metric-bar {
  margin-top: 14px;
  height: 3px;
  width: 100%;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  overflow: hidden;
}
.metric-bar-fill {
  display: block;
  height: 100%;
  width: 42%;
  border-radius: 999px;
  background: var(--app-primary);
  opacity: 0.7;
  transition: width 0.35s var(--app-ease);
}
.metric-card:hover .metric-bar-fill {
  width: 68%;
  opacity: 1;
}
.trend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.trend-title {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--app-text);
}
.trend-sub {
  margin-left: 10px;
  font-size: 12px;
  color: var(--app-text-muted);
}
.trend-time {
  font-family: var(--app-font-mono);
  font-size: 12px;
  color: var(--app-text-muted);
}
.spark-bars {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 12px;
  padding: 8px 4px 20px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--app-border);
}
.spark-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.spark-track {
  width: 100%;
  max-width: 48px;
  height: 104px;
  display: flex;
  align-items: flex-end;
  padding: 4px;
  border-radius: 10px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
}
.spark-fill {
  width: 100%;
  min-height: 22px;
  border-radius: 7px;
  background: linear-gradient(180deg, #3b82f6 0%, #2563eb 100%);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 4px;
  transition: height 0.45s var(--app-ease), filter 0.2s ease;
}
.spark-col:hover .spark-fill {
  filter: brightness(1.08);
}
.spark-val {
  font-family: var(--app-font-mono);
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.spark-date {
  font-family: var(--app-font-mono);
  font-size: 11px;
  color: var(--app-text-muted);
}
</style>
