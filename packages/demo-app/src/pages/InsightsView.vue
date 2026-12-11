<template>
  <!-- @description 全景诊断视图（展示扁平化）：默认包含 6 大高密度模块（SLA 指标、延迟趋势、资源成本账单、异常错误日志、8 列节点健康表、变更审计）；支持 AI 按需隐藏无关模块、裁剪表格列与聚焦异常节点 -->
  <div class="insights-page">
    <header class="head">
      <div>
        <div class="eyebrow">展示扁平化 · Adaptive Focus View</div>
        <h1>系统全景与经营诊断视图</h1>
        <p class="sub">
          默认展示全部 6 大高密度板块与 8 列集群大表；告诉助手你只关心哪部分，即可剔除无关噪音、只看核心内容。
        </p>
      </div>
      <div class="head-actions">
        <el-button v-if="isFiltered" type="primary" plain size="small" @click="resetView()">
          恢复完整视图（6/6）
        </el-button>
      </div>
    </header>

    <!-- AI 聚焦状态条（仅在 AI 裁剪视图后显现） -->
    <div v-if="isFiltered" class="focus-bar">
      <span class="focus-badge">AI 聚焦模式</span>
      <span class="focus-text">{{ focusDescription }}</span>
      <button type="button" class="focus-reset" @click="resetView()">恢复全部模块与列</button>
    </div>

    <div class="modules" :class="{ focused: focusedModules.length > 0 }">
      <!-- 1. SLA 核心指标 -->
      <section v-if="showModule('sla')" class="mod mod-wide">
        <div class="mod-head">
          <h2>核心 SLA 与吞吐指标</h2>
          <span class="mod-tag">实时</span>
        </div>
        <div class="kpi-grid">
          <div v-for="kpi in slaKpis" :key="kpi.label" class="kpi">
            <span class="kpi-label">{{ kpi.label }}</span>
            <strong class="kpi-val" :class="kpi.tone">{{ kpi.value }}</strong>
            <span class="kpi-sub">{{ kpi.sub }}</span>
          </div>
        </div>
      </section>

      <!-- 2. 实时延迟趋势 -->
      <section v-if="showModule('latency')" class="mod">
        <div class="mod-head">
          <h2>近 7 时段 P99 延迟趋势</h2>
          <span class="mod-tag">ms</span>
        </div>
        <div class="bars">
          <div v-for="pt in latencyPoints" :key="pt.time" class="bar-col">
            <div class="bar-track">
              <div
                class="bar-fill"
                :class="{ hot: pt.p99 > 200 }"
                :style="{ height: `${Math.max(18, Math.round((pt.p99 / 360) * 100))}%` }"
              >
                <span>{{ pt.p99 }}</span>
              </div>
            </div>
            <span class="bar-label">{{ pt.time }}</span>
          </div>
        </div>
      </section>

      <!-- 3. 月度云资源成本账单 -->
      <section v-if="showModule('cost')" class="mod">
        <div class="mod-head">
          <h2>月度云资源成本账单</h2>
          <span class="cost-total">¥48,620 <small class="up">+12.4%</small></span>
        </div>
        <div class="cost-list">
          <div v-for="item in costItems" :key="item.name" class="cost-row">
            <div class="cost-meta">
              <span class="cost-name">{{ item.name }}</span>
              <span class="cost-val">¥{{ item.amount.toLocaleString() }}（{{ item.percent }}%）</span>
            </div>
            <div class="cost-track">
              <div class="cost-fill" :class="{ warn: item.warn }" :style="{ width: `${item.percent}%` }"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 异常错误日志流 -->
      <section v-if="showModule('logs')" class="mod">
        <div class="mod-head">
          <h2>实时异常错误日志</h2>
          <span class="mod-tag danger">{{ errorLogs.length }} 条未恢复</span>
        </div>
        <div class="log-list">
          <div v-for="log in errorLogs" :key="log.traceId" class="log-item">
            <div class="log-top">
              <span class="lvl" :class="log.level.toLowerCase()">{{ log.level }}</span>
              <span class="svc">{{ log.service }}</span>
              <span class="trace">{{ log.traceId }}</span>
              <span class="time">{{ log.time }}</span>
            </div>
            <p class="log-msg">{{ log.message }}</p>
          </div>
        </div>
      </section>

      <!-- 5. 集群节点健康度大表（8 列，支持 AI 动态列裁剪与异常过滤） -->
      <section v-if="showModule('nodes')" class="mod mod-wide">
        <div class="mod-head">
          <h2>集群节点健康度（{{ visibleNodes.length }} / {{ allNodes.length }} 台）</h2>
          <span class="mod-tag">显示 {{ visibleColumns.length }} / 8 列</span>
        </div>
        <el-table :data="visibleNodes" border size="small" :row-class-name="nodeRowClass">
          <el-table-column v-if="hasCol('name')" prop="name" label="节点名" min-width="150" />
          <el-table-column v-if="hasCol('region')" prop="region" label="区域" width="110" />
          <el-table-column v-if="hasCol('status')" label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === '异常' ? 'danger' : 'success'" size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="hasCol('cpu')" prop="cpu" label="CPU" width="90" />
          <el-table-column v-if="hasCol('memory')" prop="memory" label="内存" width="90" />
          <el-table-column v-if="hasCol('p99')" label="P99 延迟" width="115">
            <template #default="{ row }">
              <span :class="{ 'p99-hot': row.p99 > 200 }">{{ row.p99 }} ms</span>
            </template>
          </el-table-column>
          <el-table-column v-if="hasCol('errorRate')" prop="errorRate" label="错误率" width="95" />
          <el-table-column v-if="hasCol('version')" prop="version" label="镜像版本" width="115" />
        </el-table>
      </section>

      <!-- 6. 近期发布与变更审计 -->
      <section v-if="showModule('changes')" class="mod mod-wide">
        <div class="mod-head">
          <h2>近期发布与配置变更审计</h2>
          <span class="mod-tag">最近 24h</span>
        </div>
        <div class="changes">
          <div v-for="chg in recentChanges" :key="chg.id" class="change-row">
            <span class="chg-time">{{ chg.time }}</span>
            <span class="chg-actor">{{ chg.actor }}</span>
            <span class="chg-desc">{{ chg.desc }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { reportData } from '../utils/httpClient'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'

export type InsightModuleId = 'sla' | 'latency' | 'cost' | 'logs' | 'nodes' | 'changes'
export type NodeColumnId = 'name' | 'region' | 'status' | 'cpu' | 'memory' | 'p99' | 'errorRate' | 'version'

const ALL_MODULES: InsightModuleId[] = ['sla', 'latency', 'cost', 'logs', 'nodes', 'changes']
const ALL_COLUMNS: NodeColumnId[] = ['name', 'region', 'status', 'cpu', 'memory', 'p99', 'errorRate', 'version']
const MODULE_LABELS: Record<InsightModuleId, string> = {
  sla: 'SLA 指标',
  latency: '延迟趋势',
  cost: '资源费用',
  logs: '异常日志',
  nodes: '节点健康表',
  changes: '变更审计',
}

const slaKpis = [
  { label: '核心可用率 (SLA)', value: '99.94%', sub: '目标 ≥ 99.95%', tone: '' },
  { label: '实时请求吞吐', value: '14,280', sub: 'QPS · 较昨日 +18%', tone: '' },
  { label: '全站 P99 延迟', value: '186 ms', sub: '华东节点轻微抖动', tone: 'warn' },
  { label: '异常告警节点', value: '2 台', sub: 'pay-gw-hz-02 / sync-hz-01', tone: 'danger' },
]

const latencyPoints = [
  { time: '10:00', p99: 118 },
  { time: '11:00', p99: 132 },
  { time: '12:00', p99: 165 },
  { time: '13:00', p99: 148 },
  { time: '14:00', p99: 242 },
  { time: '15:00', p99: 318 },
  { time: '16:00', p99: 186 },
]

const costItems = [
  { name: '计算集群 (ECS / ACK)', amount: 24800, percent: 51, warn: false },
  { name: 'ClickHouse 分析数仓', amount: 12420, percent: 26, warn: true },
  { name: '公网带宽与 CDN 流量', amount: 7100, percent: 15, warn: false },
  { name: '对象存储与日志归档', amount: 4300, percent: 8, warn: false },
]

const errorLogs = [
  {
    level: 'ERROR',
    service: '支付网关',
    traceId: 'tr-98f21a',
    time: '16:12:08',
    message: 'Upstream bank-channel timeout after 3000ms (region=华东-杭州, p99=342ms)',
  },
  {
    level: 'ERROR',
    service: '数据同步引擎',
    traceId: 'tr-98f19c',
    time: '16:09:41',
    message: 'ClickHouse write batch lag exceeded 18s on table prod_mysql.orders',
  },
  {
    level: 'WARN',
    service: '商品搜索服务',
    traceId: 'tr-98e87b',
    time: '15:54:12',
    message: 'Rate limiter triggered 429 for 3 suspicious IPs (burst=210)',
  },
]

const allNodes = [
  { name: 'pay-gw-hz-01', region: '华东-杭州', status: '正常', cpu: '42%', memory: '61%', p99: 94, errorRate: '0.02%', version: 'v2.14.0' },
  { name: 'pay-gw-hz-02', region: '华东-杭州', status: '异常', cpu: '89%', memory: '84%', p99: 342, errorRate: '2.84%', version: 'v2.14.1' },
  { name: 'sync-hz-01', region: '华东-杭州', status: '异常', cpu: '78%', memory: '91%', p99: 286, errorRate: '1.15%', version: 'v1.9.3' },
  { name: 'order-bj-01', region: '华北-北京', status: '正常', cpu: '38%', memory: '54%', p99: 82, errorRate: '0.01%', version: 'v3.4.2' },
  { name: 'order-sz-01', region: '华南-深圳', status: '正常', cpu: '45%', memory: '59%', p99: 91, errorRate: '0.03%', version: 'v3.4.2' },
  { name: 'search-sh-01', region: '华东-上海', status: '正常', cpu: '52%', memory: '63%', p99: 112, errorRate: '0.05%', version: 'v4.1.0' },
]

const recentChanges = [
  { id: 'c1', time: '15:40', actor: '林知夏', desc: '灰度发布 支付网关 v2.14.1 至华东-杭州节点 pay-gw-hz-02' },
  { id: 'c2', time: '13:15', actor: '周明', desc: '调整 ClickHouse 副本数 2 → 3（预计月度成本增加 ¥3,200）' },
  { id: 'c3', time: '10:05', actor: '系统自动', desc: '触发商品搜索防爬虫限流规则 rl-1' },
]

// 视图裁剪状态（空数组 = 显示全部 6 个模块）
const focusedModules = ref<InsightModuleId[]>([])
const visibleColumns = ref<NodeColumnId[]>([...ALL_COLUMNS])
const onlyAbnormalNodes = ref(false)
const regionFilter = ref('')

const showModule = (id: InsightModuleId): boolean =>
  focusedModules.value.length === 0 || focusedModules.value.includes(id)

const hasCol = (id: NodeColumnId): boolean => visibleColumns.value.includes(id)

const visibleNodes = computed(() =>
  allNodes.filter((n) => {
    if (onlyAbnormalNodes.value && n.status !== '异常' && n.p99 <= 200) return false
    if (regionFilter.value && !n.region.includes(regionFilter.value)) return false
    return true
  }),
)

const isFiltered = computed(
  () =>
    focusedModules.value.length > 0 ||
    visibleColumns.value.length < ALL_COLUMNS.length ||
    onlyAbnormalNodes.value ||
    regionFilter.value.length > 0,
)

const focusDescription = computed(() => {
  const parts: string[] = []
  if (focusedModules.value.length > 0) {
    parts.push(`模块：${focusedModules.value.map((m) => MODULE_LABELS[m]).join(' · ')}（${focusedModules.value.length}/6）`)
  }
  if (onlyAbnormalNodes.value) parts.push('仅看高延迟/异常节点')
  if (regionFilter.value) parts.push(`区域含「${regionFilter.value}」`)
  if (visibleColumns.value.length < ALL_COLUMNS.length) {
    parts.push(`表格精简至 ${visibleColumns.value.length} 列`)
  }
  return parts.join(' ｜ ')
})

function nodeRowClass({ row }: { row: { status: string; p99: number } }): string {
  return row.status === '异常' || row.p99 > 200 ? 'abnormal-row' : ''
}

function reportSnapshot(): void {
  reportData('insights-view', {
    focusedModules: focusedModules.value.length ? focusedModules.value : ALL_MODULES,
    totalCost: 48620,
    costItems: costItems.map((c) => ({ name: c.name, amount: c.amount, percent: c.percent })),
    errorLogs: errorLogs.map((l) => ({ level: l.level, service: l.service, message: l.message })),
    abnormalNodes: allNodes.filter((n) => n.status === '异常' || n.p99 > 200),
    visibleNodesCount: visibleNodes.value.length,
    visibleColumns: visibleColumns.value,
  })
}

// ===== 暴露给 AI 助手的视图裁剪方法 =====

/** 只聚焦展示指定的模块（可选：sla / latency / cost / logs / nodes / changes），隐藏其余无关模块 */
function focusModules(modules: InsightModuleId[]): { focused: InsightModuleId[]; hiddenCount: number } {
  const valid = modules.filter((m): m is InsightModuleId => ALL_MODULES.includes(m))
  focusedModules.value = valid
  reportSnapshot()
  return { focused: valid, hiddenCount: ALL_MODULES.length - valid.length }
}

/** 聚焦异常/高延迟节点：收起无关模块、只保留节点表并可同时裁剪表格列 */
function focusAbnormalNodes(options: { columns?: NodeColumnId[]; region?: string } = {}): {
  nodes: typeof allNodes
  columns: NodeColumnId[]
} {
  focusedModules.value = ['nodes']
  onlyAbnormalNodes.value = true
  regionFilter.value = options.region ?? ''
  if (options.columns?.length) {
    const validCols = options.columns.filter((c): c is NodeColumnId => ALL_COLUMNS.includes(c))
    if (validCols.length) visibleColumns.value = validCols
  }
  reportSnapshot()
  return { nodes: visibleNodes.value, columns: [...visibleColumns.value] }
}

/** 裁剪集群节点表要显示的列（name / region / status / cpu / memory / p99 / errorRate / version） */
function setNodeColumns(columns: NodeColumnId[]): { columns: NodeColumnId[] } {
  const valid = columns.filter((c): c is NodeColumnId => ALL_COLUMNS.includes(c))
  if (valid.length) visibleColumns.value = valid
  reportSnapshot()
  return { columns: [...visibleColumns.value] }
}

/** 恢复完整 6 模块与全部 8 列 */
function resetView(): { restored: true } {
  focusedModules.value = []
  visibleColumns.value = [...ALL_COLUMNS]
  onlyAbnormalNodes.value = false
  regionFilter.value = ''
  reportSnapshot()
  return { restored: true }
}

/** 重新上报当前全景视图数据 */
function refresh(): { modules: number; abnormalNodes: number } {
  reportSnapshot()
  return {
    modules: focusedModules.value.length || ALL_MODULES.length,
    abnormalNodes: allNodes.filter((n) => n.status === '异常').length,
  }
}

/** 打开一个独立子 MCP 浮层（支持同时开多个：rate-limit 限流浮层 / log-inspector 日志浮层） */
function openChildOverlay(input: OpenOverlayInput) {
  return openOverlay(input)
}

/** 更新指定子 MCP 浮层（不传 instanceId 时默认作用于当前对话焦点浮层） */
function updateChildOverlay(instanceId: string | undefined, patch: Record<string, unknown>) {
  return updateOverlay(instanceId, patch)
}

/** 关闭指定子 MCP 浮层 */
function closeChildOverlay(instanceId?: string) {
  return closeOverlay(instanceId)
}

/** 查看当前所有活着的浮层子 MCP 与注意力焦点 */
function listChildOverlays() {
  return listOverlays()
}

defineExpose({
  focusModules,
  focusAbnormalNodes,
  setNodeColumns,
  resetView,
  refresh,
  openOverlay: openChildOverlay,
  updateOverlay: updateChildOverlay,
  closeOverlay: closeChildOverlay,
  listOverlays: listChildOverlays,
})

onMounted(() => reportSnapshot())
</script>

<style scoped>
.insights-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.eyebrow {
  font-family: var(--app-font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--app-primary);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin-bottom: 6px;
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
.focus-text {
  font-weight: 500;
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
.focus-reset:hover {
  text-decoration: underline;
}
.modules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.mod {
  padding: 20px 22px;
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
  transition: transform 0.24s var(--app-ease), box-shadow 0.24s var(--app-ease);
}
.mod-wide {
  grid-column: 1 / -1;
}
.mod-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}
.mod-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.mod-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
  font-family: var(--app-font-mono);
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
  gap: 14px;
}
.kpi {
  padding: 14px 16px;
  border-radius: var(--app-radius);
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  color: var(--app-text);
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
  height: 120px;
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
.bar-fill.hot {
  background: linear-gradient(180deg, #f97316 0%, #dc2626 100%);
}
.bar-label {
  font-family: var(--app-font-mono);
  font-size: 11px;
  color: var(--app-text-muted);
}
.cost-total {
  font-family: var(--app-font-mono);
  font-size: 16px;
  font-weight: 700;
  color: var(--app-text);
}
.cost-total .up {
  font-size: 11px;
  color: var(--app-warning);
  margin-left: 4px;
}
.cost-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cost-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  margin-bottom: 6px;
}
.cost-name {
  font-weight: 500;
  color: var(--app-text);
}
.cost-val {
  font-family: var(--app-font-mono);
  color: var(--app-text-secondary);
}
.cost-track {
  height: 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  overflow: hidden;
}
.cost-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--app-primary);
}
.cost-fill.warn {
  background: var(--app-warning);
}
.log-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.log-item {
  padding: 10px 12px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
}
.log-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  margin-bottom: 4px;
}
.lvl {
  padding: 1px 6px;
  border-radius: 5px;
  font-family: var(--app-font-mono);
  font-weight: 600;
  font-size: 10.5px;
}
.lvl.error {
  background: #fee2e2;
  color: #b91c1c;
}
.lvl.warn {
  background: #fef3c7;
  color: #b45309;
}
.svc {
  font-weight: 600;
  color: var(--app-text);
}
.trace,
.time {
  font-family: var(--app-font-mono);
  color: var(--app-text-muted);
}
.time {
  margin-left: auto;
}
.log-msg {
  margin: 0;
  font-family: var(--app-font-mono);
  font-size: 12px;
  color: var(--app-text-secondary);
  word-break: break-word;
}
.p99-hot {
  font-family: var(--app-font-mono);
  font-weight: 600;
  color: var(--app-danger);
}
:deep(.abnormal-row) {
  background: rgba(220, 38, 38, 0.04);
}
.changes {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.change-row {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--app-surface-subtle);
}
.chg-time {
  font-family: var(--app-font-mono);
  color: var(--app-text-muted);
}
.chg-actor {
  font-weight: 600;
  color: var(--app-text);
}
.chg-desc {
  color: var(--app-text-secondary);
}
@media (max-width: 900px) {
  .modules,
  .kpi-grid {
    grid-template-columns: 1fr;
  }
}
</style>
