<template>
  <!-- @description 配置中心（配置扁平化）：包含流量治理（限流与高级熔断抽屉）、实时数据同步（3 组 12 项复杂配置）与告警渠道三个标签页；支持 AI 一步穿透层级并预填参数，保存由人工确认 -->
  <div class="config-page">
    <header class="head">
      <div>
        <div class="eyebrow">配置扁平化 · Flattened Configuration</div>
        <h1>服务治理与数据同步配置中心</h1>
        <p class="sub">
          传统路径需要跨 3 个标签页、展开高级折叠组并手填十几项参数；通过对话可一步穿透并预填，最后由你核对提交。
        </p>
      </div>
      <div class="head-actions">
        <el-button size="small" @click="resetDemoData">重置演示数据</el-button>
      </div>
    </header>

    <el-tabs v-model="activeTab" class="tabs">
      <!-- Tab 1: 流量治理（含深层嵌套抽屉 + 高级熔断折叠组） -->
      <el-tab-pane label="流量治理（限流与熔断）" name="traffic">
        <div class="toolbar">
          <div class="toolbar-info">
            <span class="count">已生效规则 {{ rules.length }} 条</span>
            <span class="hint">手点路径：流量治理 → 新建规则抽屉 → 展开高级熔断 → 填写 9 项参数</span>
          </div>
          <el-button type="primary" size="small" @click="openEmptyDrawer">新建限流与熔断规则</el-button>
        </div>

        <el-table :data="rules" border>
          <el-table-column prop="service" label="目标服务" width="140" />
          <el-table-column prop="targetPath" label="匹配路径" min-width="160" />
          <el-table-column prop="limitType" label="限流维度" width="110" />
          <el-table-column label="QPS / 突发" width="130">
            <template #default="{ row }">{{ row.qpsLimit }} / {{ row.burst }}</template>
          </el-table-column>
          <el-table-column prop="statusCode" label="拒绝状态码" width="105" />
          <el-table-column label="熔断保护" width="140">
            <template #default="{ row }">
              <el-tag :type="row.enableCircuitBreaker ? 'success' : 'info'" size="small">
                {{ row.enableCircuitBreaker ? `开启 (${row.errorRateThreshold}%)` : '未开启' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="note" label="说明" min-width="150" />
        </el-table>
      </el-tab-pane>

      <!-- Tab 2: 实时数据同步（3 大分组 12 项复杂参数） -->
      <el-tab-pane label="实时数据同步（12 项策略）" name="sync">
        <div v-if="syncPrefillHint" class="ai-banner">
          <span class="ai-badge">AI 已预填</span>
          <span>{{ syncPrefillHint }}</span>
        </div>

        <div class="sync-grid" :class="{ 'ai-glow': Boolean(syncPrefillHint) }">
          <section class="group-card">
            <h3>1. 源端与目标端</h3>
            <el-form label-position="top" size="small">
              <el-form-item label="任务名称">
                <el-input v-model="syncForm.name" placeholder="例如：订单表实时同步数仓" />
              </el-form-item>
              <div class="row-2">
                <el-form-item label="源数据库">
                  <el-input v-model="syncForm.sourceDb" placeholder="prod_mysql_orders" />
                </el-form-item>
                <el-form-item label="源数据表">
                  <el-input v-model="syncForm.sourceTable" placeholder="orders" />
                </el-form-item>
              </div>
              <div class="row-2">
                <el-form-item label="目标数仓">
                  <el-input v-model="syncForm.targetWarehouse" placeholder="clickhouse_analytics" />
                </el-form-item>
                <el-form-item label="同步模式">
                  <el-select v-model="syncForm.mode" style="width: 100%">
                    <el-option label="实时增量 (CDC Binlog)" value="cdc-realtime" />
                    <el-option label="定时微批 (每 5 分钟)" value="micro-batch" />
                    <el-option label="每日全量覆盖" value="daily-full" />
                  </el-select>
                </el-form-item>
              </div>
            </el-form>
          </section>

          <section class="group-card">
            <h3>2. 吞吐与容错策略</h3>
            <el-form label-position="top" size="small">
              <div class="row-2">
                <el-form-item label="并行度 (Workers)">
                  <el-input-number v-model="syncForm.concurrency" :min="1" :max="64" style="width: 100%" />
                </el-form-item>
                <el-form-item label="单批行数">
                  <el-input-number v-model="syncForm.batchSize" :min="100" :max="20000" :step="500" style="width: 100%" />
                </el-form-item>
              </div>
              <div class="row-2">
                <el-form-item label="失败重试次数">
                  <el-input-number v-model="syncForm.retryCount" :min="0" :max="10" style="width: 100%" />
                </el-form-item>
                <el-form-item label="避开业务高峰">
                  <el-switch v-model="syncForm.avoidPeakHours" active-text="开启" inactive-text="关闭" />
                </el-form-item>
              </div>
            </el-form>
          </section>

          <section class="group-card">
            <h3>3. 隐私脱敏与延迟告警</h3>
            <el-form label-position="top" size="small">
              <div class="row-2">
                <el-form-item label="敏感脱敏字段">
                  <el-input v-model="syncForm.maskFields" placeholder="如：phone, id_card" />
                </el-form-item>
                <el-form-item label="脱敏算法">
                  <el-select v-model="syncForm.maskStrategy" style="width: 100%">
                    <el-option label="中间四位掩码 (Mask)" value="mask" />
                    <el-option label="SHA-256 不可逆哈希" value="sha256" />
                    <el-option label="不脱敏" value="none" />
                  </el-select>
                </el-form-item>
              </div>
              <div class="row-2">
                <el-form-item label="延迟告警阈值 (秒)">
                  <el-input-number v-model="syncForm.lagThresholdSec" :min="1" :max="600" style="width: 100%" />
                </el-form-item>
                <el-form-item label="告警通知渠道">
                  <el-select v-model="syncForm.alertChannel" style="width: 100%" placeholder="请选择通知渠道">
                    <el-option label="飞书机器人" value="飞书" />
                    <el-option label="钉钉告警群" value="钉钉" />
                    <el-option label="值班邮件" value="邮件" />
                  </el-select>
                </el-form-item>
              </div>
            </el-form>
          </section>
        </div>

        <div class="sync-footer">
          <span class="hint">安全边界：AI 仅预填配置，最终启动同步任务由你点击确认</span>
          <el-button type="primary" @click="submitSyncPipeline">启动同步任务</el-button>
        </div>

        <h3 class="sub-heading">运行中的同步任务（{{ pipelines.length }}）</h3>
        <el-table :data="pipelines" border size="small">
          <el-table-column prop="name" label="任务名称" min-width="160" />
          <el-table-column label="同步链路" min-width="200">
            <template #default="{ row }">{{ row.sourceDb }}.{{ row.sourceTable }} → {{ row.targetWarehouse }}</template>
          </el-table-column>
          <el-table-column prop="mode" label="模式" width="120" />
          <el-table-column prop="maskFields" label="脱敏字段" width="120" />
          <el-table-column label="延迟告警" width="140">
            <template #default="{ row }">&gt;{{ row.lagThresholdSec }}s · {{ row.alertChannel }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default><el-tag type="success" size="small">运行中</el-tag></template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- Tab 3: 告警渠道 -->
      <el-tab-pane label="告警渠道" name="alerts">
        <el-table :data="alertChannels" border>
          <el-table-column prop="name" label="渠道名称" width="140" />
          <el-table-column prop="type" label="类型" width="110" />
          <el-table-column prop="target" label="接收目标" min-width="240" />
          <el-table-column label="状态" width="100">
            <template #default><el-tag type="success" size="small">已连通</el-tag></template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <!-- 嵌套抽屉：限流规则 + 高级熔断（AI 可一步穿透至此并预填） -->
    <el-drawer
      v-model="drawerOpen"
      title="新建限流与熔断规则"
      size="460px"
      destroy-on-close
    >
      <div v-if="drawerPrefillHint" class="ai-banner drawer-banner">
        <span class="ai-badge">AI 已穿透 4 层并预填</span>
        <span>{{ drawerPrefillHint }}</span>
      </div>

      <el-form label-position="top" size="small" :class="{ 'ai-glow-box': Boolean(drawerPrefillHint) }">
        <el-form-item label="目标服务">
          <el-input v-model="rateForm.service" placeholder="如：支付网关 / 订单服务" />
        </el-form-item>
        <el-form-item label="匹配路径">
          <el-input v-model="rateForm.targetPath" placeholder="/api/pay/*" />
        </el-form-item>
        <div class="row-2">
          <el-form-item label="限流维度">
            <el-select v-model="rateForm.limitType" style="width: 100%">
              <el-option label="按单 IP 限流" value="单 IP" />
              <el-option label="按用户 ID 限流" value="单用户" />
              <el-option label="全局总量限流" value="全局" />
            </el-select>
          </el-form-item>
          <el-form-item label="触发返回状态码">
            <el-input-number v-model="rateForm.statusCode" :min="400" :max="599" style="width: 100%" />
          </el-form-item>
        </div>
        <div class="row-2">
          <el-form-item label="每秒限流阈值 (QPS)">
            <el-input-number v-model="rateForm.qpsLimit" :min="1" :max="100000" style="width: 100%" />
          </el-form-item>
          <el-form-item label="允许突发流量 (Burst)">
            <el-input-number v-model="rateForm.burst" :min="1" :max="100000" style="width: 100%" />
          </el-form-item>
        </div>

        <el-collapse v-model="advancedOpen" class="adv-collapse">
          <el-collapse-item title="高级熔断策略（默认折叠）" name="circuit">
            <el-form-item label="开启自动熔断">
              <el-switch v-model="rateForm.enableCircuitBreaker" active-text="已开启" inactive-text="关闭" />
            </el-form-item>
            <div v-if="rateForm.enableCircuitBreaker" class="row-2">
              <el-form-item label="错误率熔断阈值 (%)">
                <el-input-number v-model="rateForm.errorRateThreshold" :min="1" :max="100" style="width: 100%" />
              </el-form-item>
              <el-form-item label="熔断窗口 (秒)">
                <el-input-number v-model="rateForm.breakDurationSec" :min="5" :max="300" style="width: 100%" />
              </el-form-item>
            </div>
          </el-collapse-item>
        </el-collapse>

        <el-form-item label="备注说明" style="margin-top: 12px">
          <el-input v-model="rateForm.note" placeholder="策略背景说明" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="drawerOpen = false">取消</el-button>
        <el-button type="primary" @click="saveRateLimit">确认保存规则</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { reportData } from '../utils/httpClient'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'

export type ConfigTab = 'traffic' | 'sync' | 'alerts'

export interface RateLimitRule {
  id: string
  service: string
  targetPath: string
  limitType: '单 IP' | '单用户' | '全局'
  qpsLimit: number
  burst: number
  statusCode: number
  enableCircuitBreaker: boolean
  errorRateThreshold: number
  breakDurationSec: number
  note: string
}

export interface RateLimitPreset {
  service?: string
  targetPath?: string
  limitType?: '单 IP' | '单用户' | '全局'
  qpsLimit?: number
  burst?: number
  statusCode?: number
  enableCircuitBreaker?: boolean
  errorRateThreshold?: number
  breakDurationSec?: number
  note?: string
}

export interface SyncPipeline {
  id: string
  name: string
  sourceDb: string
  sourceTable: string
  targetWarehouse: string
  mode: 'cdc-realtime' | 'micro-batch' | 'daily-full'
  concurrency: number
  batchSize: number
  retryCount: number
  avoidPeakHours: boolean
  maskFields: string
  maskStrategy: 'mask' | 'sha256' | 'none'
  lagThresholdSec: number
  alertChannel: '飞书' | '钉钉' | '邮件' | ''
}

export interface SyncPipelinePreset {
  name?: string
  sourceDb?: string
  sourceTable?: string
  targetWarehouse?: string
  mode?: 'cdc-realtime' | 'micro-batch' | 'daily-full'
  concurrency?: number
  batchSize?: number
  retryCount?: number
  avoidPeakHours?: boolean
  maskFields?: string
  maskStrategy?: 'mask' | 'sha256' | 'none'
  lagThresholdSec?: number
  alertChannel?: '飞书' | '钉钉' | '邮件'
}

const STORAGE_RULES_KEY = 'wa_showcase_rate_rules_v1'
const STORAGE_PIPELINES_KEY = 'wa_showcase_sync_pipelines_v1'

const DEFAULT_RULES: RateLimitRule[] = [
  {
    id: 'rl-1',
    service: '商品搜索服务',
    targetPath: '/api/search/*',
    limitType: '单 IP',
    qpsLimit: 120,
    burst: 200,
    statusCode: 429,
    enableCircuitBreaker: false,
    errorRateThreshold: 20,
    breakDurationSec: 30,
    note: '防爬虫基础限流',
  },
  {
    id: 'rl-2',
    service: '账单导出服务',
    targetPath: '/api/billing/export',
    limitType: '单用户',
    qpsLimit: 10,
    burst: 15,
    statusCode: 429,
    enableCircuitBreaker: true,
    errorRateThreshold: 15,
    breakDurationSec: 60,
    note: '重型查询保护',
  },
]

const DEFAULT_PIPELINES: SyncPipeline[] = [
  {
    id: 'sp-1',
    name: '用户行为日志入仓',
    sourceDb: 'prod_events',
    sourceTable: 'user_clicks',
    targetWarehouse: 'clickhouse_analytics',
    mode: 'micro-batch',
    concurrency: 8,
    batchSize: 5000,
    retryCount: 3,
    avoidPeakHours: true,
    maskFields: 'ip_address',
    maskStrategy: 'sha256',
    lagThresholdSec: 30,
    alertChannel: '飞书',
  },
]

const alertChannels = [
  { name: '飞书值班机器人', type: '飞书', target: '核心研发告警群 (#oncall-core)' },
  { name: '钉钉运维群', type: '钉钉', target: 'SRE 基础设施值班组' },
  { name: '值班邮箱组', type: '邮件', target: 'sre-alerts@aether.dev' },
]

function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : structuredClone(fallback)
  } catch {
    return structuredClone(fallback)
  }
}

const activeTab = ref<ConfigTab>('traffic')
const rules = ref<RateLimitRule[]>(loadSaved(STORAGE_RULES_KEY, DEFAULT_RULES))
const pipelines = ref<SyncPipeline[]>(loadSaved(STORAGE_PIPELINES_KEY, DEFAULT_PIPELINES))

const drawerOpen = ref(false)
const advancedOpen = ref<string[]>([])
const drawerPrefillHint = ref('')
const syncPrefillHint = ref('')

const rateForm = reactive<Omit<RateLimitRule, 'id'>>({
  service: '',
  targetPath: '/api/*',
  limitType: '单 IP',
  qpsLimit: 100,
  burst: 150,
  statusCode: 429,
  enableCircuitBreaker: false,
  errorRateThreshold: 20,
  breakDurationSec: 30,
  note: '',
})

const syncForm = reactive<Omit<SyncPipeline, 'id'>>({
  name: '',
  sourceDb: 'prod_mysql',
  sourceTable: '',
  targetWarehouse: 'clickhouse_analytics',
  mode: 'cdc-realtime',
  concurrency: 4,
  batchSize: 2000,
  retryCount: 3,
  avoidPeakHours: false,
  maskFields: '',
  maskStrategy: 'mask',
  lagThresholdSec: 15,
  alertChannel: '',
})

function reportSummary(source = 'config-center'): void {
  reportData(source, {
    activeTab: activeTab.value,
    rateLimitRulesCount: rules.value.length,
    rateLimitRules: rules.value.map((r) => ({
      id: r.id,
      service: r.service,
      qpsLimit: r.qpsLimit,
      statusCode: r.statusCode,
      enableCircuitBreaker: r.enableCircuitBreaker,
    })),
    syncPipelinesCount: pipelines.value.length,
    syncPipelines: pipelines.value.map((p) => ({
      id: p.id,
      name: p.name,
      sourceTable: p.sourceTable,
      targetWarehouse: p.targetWarehouse,
      maskFields: p.maskFields,
      lagThresholdSec: p.lagThresholdSec,
      alertChannel: p.alertChannel,
    })),
  })
}

function openEmptyDrawer(): void {
  drawerPrefillHint.value = ''
  Object.assign(rateForm, {
    service: '',
    targetPath: '/api/*',
    limitType: '单 IP',
    qpsLimit: 100,
    burst: 150,
    statusCode: 429,
    enableCircuitBreaker: false,
    errorRateThreshold: 20,
    breakDurationSec: 30,
    note: '',
  })
  advancedOpen.value = []
  drawerOpen.value = true
}

// 写操作：不放进 defineExpose，永远由用户在页面上点击确认
function saveRateLimit(): void {
  if (!rateForm.service.trim()) {
    ElMessage.warning('请填写目标服务名称')
    return
  }
  const created: RateLimitRule = {
    id: `rl-${Date.now().toString(36)}`,
    ...rateForm,
  }
  rules.value = [created, ...rules.value]
  localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(rules.value))
  drawerOpen.value = false
  drawerPrefillHint.value = ''
  ElMessage.success(`已保存「${created.service}」限流规则`)
  reportData('config-rate-limit-saved', created)
  reportSummary('config-center')
}

function submitSyncPipeline(): void {
  if (!syncForm.name.trim() || !syncForm.sourceTable.trim()) {
    ElMessage.warning('请填写任务名称与源数据表')
    return
  }
  if (!syncForm.alertChannel) {
    ElMessage.warning('请选择告警通知渠道')
    return
  }
  const created: SyncPipeline = {
    id: `sp-${Date.now().toString(36)}`,
    ...syncForm,
  }
  pipelines.value = [created, ...pipelines.value]
  localStorage.setItem(STORAGE_PIPELINES_KEY, JSON.stringify(pipelines.value))
  syncPrefillHint.value = ''
  ElMessage.success(`已启动实时同步任务「${created.name}」`)
  reportData('config-sync-started', created)
  reportSummary('config-center')
}

function resetDemoData(): void {
  rules.value = structuredClone(DEFAULT_RULES)
  pipelines.value = structuredClone(DEFAULT_PIPELINES)
  localStorage.removeItem(STORAGE_RULES_KEY)
  localStorage.removeItem(STORAGE_PIPELINES_KEY)
  drawerPrefillHint.value = ''
  syncPrefillHint.value = ''
  ElMessage.info('已恢复默认演示配置')
  reportSummary('config-center')
}

// ===== 暴露给 AI 助手的方法（只做跳转 Tab / 打开抽屉 / 预填 / 读取，绝不代点提交）=====

/** 切换配置中心的标签页（traffic | sync | alerts） */
function switchTab(tab: ConfigTab): { activeTab: ConfigTab } {
  activeTab.value = tab
  return { activeTab: activeTab.value }
}

/** 一步穿透「流量治理 → 新建限流抽屉 → 高级熔断折叠组」并预填全部参数（不提交） */
function openRateLimitDrawer(preset: RateLimitPreset = {}): {
  ui: string
  open: boolean
  form: Omit<RateLimitRule, 'id'>
} {
  activeTab.value = 'traffic'
  const qps = preset.qpsLimit ?? 200
  Object.assign(rateForm, {
    service: preset.service ?? '支付网关',
    targetPath: preset.targetPath ?? (preset.service?.includes('支付') ? '/api/pay/*' : '/api/*'),
    limitType: preset.limitType ?? '单 IP',
    qpsLimit: qps,
    burst: preset.burst ?? Math.round(qps * 1.5),
    statusCode: preset.statusCode ?? 429,
    enableCircuitBreaker: preset.enableCircuitBreaker ?? true,
    errorRateThreshold: preset.errorRateThreshold ?? 15,
    breakDurationSec: preset.breakDurationSec ?? 30,
    note: preset.note ?? '由 AI 助手根据对话意图自动预填',
  })
  advancedOpen.value = rateForm.enableCircuitBreaker ? ['circuit'] : []
  drawerPrefillHint.value = '请核对以下参数（高级熔断组已自动展开），确认无误后点击底部「确认保存规则」。'
  drawerOpen.value = true
  return { ui: 'rate-limit-drawer', open: true, form: { ...rateForm } }
}

/** 切换到「实时数据同步」标签页并一次性预填 3 大分组的 12 项复杂配置（不启动任务） */
function prefillSyncPipeline(preset: SyncPipelinePreset = {}): {
  ui: string
  activeTab: ConfigTab
  form: Omit<SyncPipeline, 'id'>
} {
  activeTab.value = 'sync'
  const table = preset.sourceTable ?? 'orders'
  Object.assign(syncForm, {
    name: preset.name ?? `${table} 实时同步至数仓`,
    sourceDb: preset.sourceDb ?? 'prod_mysql_orders',
    sourceTable: table,
    targetWarehouse: preset.targetWarehouse ?? 'clickhouse_analytics',
    mode: preset.mode ?? 'cdc-realtime',
    concurrency: preset.concurrency ?? 8,
    batchSize: preset.batchSize ?? 2000,
    retryCount: preset.retryCount ?? 3,
    avoidPeakHours: preset.avoidPeakHours ?? true,
    maskFields: preset.maskFields ?? 'phone',
    maskStrategy: preset.maskStrategy ?? 'mask',
    lagThresholdSec: preset.lagThresholdSec ?? 10,
    alertChannel: preset.alertChannel ?? '飞书',
  })
  syncPrefillHint.value = '已将你的业务目标翻译为 3 组共 12 项专业配置，请核对后点击下方「启动同步任务」。'
  return { ui: 'sync-pipeline-form', activeTab: 'sync', form: { ...syncForm } }
}

/** 读取当前配置中心的规则与任务摘要并上报 */
function getSummary(): { rateLimitRulesCount: number; syncPipelinesCount: number; activeTab: ConfigTab } {
  reportSummary('config-center')
  return {
    activeTab: activeTab.value,
    rateLimitRulesCount: rules.value.length,
    syncPipelinesCount: pipelines.value.length,
  }
}

/** 打开独立子 MCP 浮层（rate-limit / log-inspector），不离开当前配置页 */
function openChildOverlay(input: OpenOverlayInput) {
  return openOverlay(input)
}

/** 更新指定浮层子 MCP（缺省 instanceId 作用于当前对话焦点） */
function updateChildOverlay(instanceId: string | undefined, patch: Record<string, unknown>) {
  return updateOverlay(instanceId, patch)
}

/** 关闭指定浮层子 MCP */
function closeChildOverlay(instanceId?: string) {
  return closeOverlay(instanceId)
}

/** 列出当前所有浮层子 MCP 与注意力焦点 */
function listChildOverlays() {
  return listOverlays()
}

defineExpose({
  switchTab,
  openRateLimitDrawer,
  prefillSyncPipeline,
  getSummary,
  openOverlay: openChildOverlay,
  updateOverlay: updateChildOverlay,
  closeOverlay: closeChildOverlay,
  listOverlays: listChildOverlays,
})

onMounted(() => reportSummary('config-center'))
</script>

<style scoped>
.config-page {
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
.tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.toolbar-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.count {
  font-size: 13px;
  font-weight: 600;
  color: var(--app-text);
}
.hint {
  font-size: 12px;
  color: var(--app-text-muted);
}
.ai-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--app-radius);
  background: rgba(37, 99, 235, 0.08);
  border: 1px solid rgba(37, 99, 235, 0.24);
  color: #1e3a8a;
  font-size: 12.5px;
  margin-bottom: 16px;
}
.drawer-banner {
  margin-bottom: 14px;
}
.ai-badge {
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--app-primary);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}
.sync-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  border-radius: var(--app-radius-lg);
  transition: box-shadow 0.3s ease;
}
.sync-grid.ai-glow {
  padding: 12px;
  background: rgba(37, 99, 235, 0.03);
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.22);
}
.group-card {
  padding: 18px;
  border-radius: var(--app-radius);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-xs);
}
.group-card h3 {
  margin: 0 0 14px;
  font-size: 14px;
  font-weight: 600;
  color: var(--app-text);
}
.row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.sync-footer {
  margin-top: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--app-radius);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
}
.sub-heading {
  margin: 24px 0 12px;
  font-size: 14px;
  font-weight: 600;
}
.adv-collapse {
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}
.ai-glow-box {
  padding: 12px;
  border-radius: var(--app-radius);
  background: rgba(37, 99, 235, 0.03);
  border: 1px solid rgba(37, 99, 235, 0.2);
}
@media (max-width: 980px) {
  .sync-grid {
    grid-template-columns: 1fr;
  }
}
</style>
