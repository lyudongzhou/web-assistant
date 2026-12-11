<template>
  <!-- 多浮层子 MCP 宿主：支持同时挂载多个 Overlay 实例，点击任意浮窗即切换对话焦点 -->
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
        <button
          type="button"
          class="ov-close"
          title="关闭浮层"
          @click.stop="closeOverlay(ov.instanceId)"
        >
          ×
        </button>
      </header>

      <!-- 子 MCP 类型 1：限流策略原子浮层 -->
      <div v-if="ov.kind === 'rate-limit'" class="ov-body">
        <div class="field-row">
          <label>目标服务</label>
          <el-input
            v-model="(ov.state as RateLimitOverlayState).service"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>
        <div class="field-row">
          <label>匹配路径</label>
          <el-input
            v-model="(ov.state as RateLimitOverlayState).targetPath"
            size="small"
            @change="onManualChange(ov)"
          />
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>限流维度</label>
            <el-select
              v-model="(ov.state as RateLimitOverlayState).limitType"
              size="small"
              style="width: 100%"
              @change="onManualChange(ov)"
            >
              <el-option label="单 IP" value="单 IP" />
              <el-option label="单用户" value="单用户" />
              <el-option label="全局" value="全局" />
            </el-select>
          </div>
          <div class="field-row">
            <label>QPS 阈值</label>
            <el-input-number
              v-model="(ov.state as RateLimitOverlayState).qpsLimit"
              size="small"
              :min="1"
              :max="100000"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
        </div>
        <div class="field-grid">
          <div class="field-row">
            <label>状态码</label>
            <el-input-number
              v-model="(ov.state as RateLimitOverlayState).statusCode"
              size="small"
              :min="400"
              :max="599"
              controls-position="right"
              style="width: 100%"
              @change="onManualChange(ov)"
            />
          </div>
          <div class="field-row">
            <label>自动熔断</label>
            <el-switch
              v-model="(ov.state as RateLimitOverlayState).enableCircuitBreaker"
              size="small"
              active-text="开"
              inactive-text="关"
              @change="onManualChange(ov)"
            />
          </div>
        </div>

        <footer class="ov-foot">
          <span class="ov-hint">
            {{ (ov.state as RateLimitOverlayState).saved ? '已生效并同步配置中心' : '人工确认后生效' }}
          </span>
          <el-button
            type="primary"
            size="small"
            :disabled="(ov.state as RateLimitOverlayState).saved"
            @click.stop="saveRateLimitOverlay(ov)"
          >
            {{ (ov.state as RateLimitOverlayState).saved ? '已保存' : '确认保存' }}
          </el-button>
        </footer>
      </div>

      <!-- 子 MCP 类型 2：实时日志速查原子浮层 -->
      <div v-else class="ov-body">
        <div class="log-filters">
          <el-input
            v-model="(ov.state as LogInspectorOverlayState).serviceFilter"
            size="small"
            placeholder="按服务筛选（如 支付网关）"
            clearable
            @input="onManualChange(ov)"
          />
          <el-select
            v-model="(ov.state as LogInspectorOverlayState).levelFilter"
            size="small"
            placeholder="级别"
            clearable
            style="width: 96px"
            @change="onManualChange(ov)"
          >
            <el-option label="ERROR" value="ERROR" />
            <el-option label="WARN" value="WARN" />
          </el-select>
        </div>
        <div class="ov-logs">
          <div v-for="log in filteredLogs(ov.state as LogInspectorOverlayState)" :key="log.traceId" class="ov-log">
            <div class="ov-log-top">
              <span class="lvl" :class="log.level.toLowerCase()">{{ log.level }}</span>
              <span class="svc">{{ log.service }}</span>
              <span class="time">{{ log.time }}</span>
            </div>
            <p class="msg">{{ log.message }}</p>
          </div>
          <p v-if="!filteredLogs(ov.state as LogInspectorOverlayState).length" class="empty">
            没有匹配的日志
          </p>
        </div>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import {
  closeOverlay,
  focusId,
  overlays,
  reportActiveMcpTree,
  setFocus,
  type LogInspectorOverlayState,
  type OverlayInstance,
  type RateLimitOverlayState,
} from '../mcp/overlayStore'
import { reportData } from '../utils/httpClient'

const STORAGE_RULES_KEY = 'wa_showcase_rate_rules_v1'

const SAMPLE_LOGS = [
  {
    level: 'ERROR',
    service: '支付网关',
    traceId: 'tr-98f21a',
    time: '16:12:08',
    message: 'Upstream bank-channel timeout 3000ms (pay-gw-hz-02, p99=342ms)',
  },
  {
    level: 'ERROR',
    service: '数据同步引擎',
    traceId: 'tr-98f19c',
    time: '16:09:41',
    message: 'ClickHouse write batch lag exceeded 18s on prod_mysql.orders',
  },
  {
    level: 'WARN',
    service: '订单服务',
    traceId: 'tr-98e91d',
    time: '16:04:22',
    message: 'Burst traffic 190 QPS approaching threshold on /api/orders/create',
  },
  {
    level: 'WARN',
    service: '商品搜索服务',
    traceId: 'tr-98e87b',
    time: '15:54:12',
    message: 'Rate limiter triggered 429 for 3 suspicious IPs',
  },
]

function filteredLogs(state: LogInspectorOverlayState) {
  return SAMPLE_LOGS.filter((log) => {
    if (state.serviceFilter && !log.service.includes(state.serviceFilter)) return false
    if (state.levelFilter && log.level !== state.levelFilter) return false
    return true
  })
}

function onManualChange(ov: OverlayInstance): void {
  if (ov.kind === 'rate-limit') {
    const s = ov.state as RateLimitOverlayState
    if (s.service.trim()) ov.title = `${s.service.trim()}限流`
    s.saved = false
  }
  reportActiveMcpTree()
}

function saveRateLimitOverlay(ov: OverlayInstance): void {
  const s = ov.state as RateLimitOverlayState
  if (!s.service.trim()) {
    ElMessage.warning('请填写目标服务名称')
    return
  }
  try {
    const raw = localStorage.getItem(STORAGE_RULES_KEY)
    const list = raw ? (JSON.parse(raw) as unknown[]) : []
    list.unshift({
      id: `rl-${Date.now().toString(36)}`,
      service: s.service,
      targetPath: s.targetPath,
      limitType: s.limitType,
      qpsLimit: s.qpsLimit,
      burst: Math.round(s.qpsLimit * 1.5),
      statusCode: s.statusCode,
      enableCircuitBreaker: s.enableCircuitBreaker,
      errorRateThreshold: 15,
      breakDurationSec: 30,
      note: `由浮层子 MCP (${ov.instanceId}) 保存`,
    })
    localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(list))
  } catch {
    // 忽略存储异常
  }
  s.saved = true
  ElMessage.success(`已保存「${s.service}」限流策略（${s.qpsLimit} QPS）`)
  reportData('overlay-rate-limit-saved', { instanceId: ov.instanceId, ...s })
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
  background: rgba(255, 255, 255, 0.92);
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
  box-shadow:
    0 0 0 3px var(--app-primary-ring),
    0 20px 48px -14px rgba(37, 99, 235, 0.26);
}
.ov-card.pulsing {
  border-color: var(--app-primary);
  box-shadow:
    0 0 0 5px rgba(37, 99, 235, 0.24),
    0 20px 50px -12px rgba(37, 99, 235, 0.32);
}
.ov-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--app-border);
  background: rgba(248, 250, 252, 0.8);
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
.log-filters {
  display: flex;
  gap: 6px;
}
.ov-logs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 210px;
  overflow-y: auto;
}
.ov-log {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
}
.ov-log-top {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  margin-bottom: 3px;
}
.lvl {
  padding: 0 5px;
  border-radius: 4px;
  font-family: var(--app-font-mono);
  font-size: 10px;
  font-weight: 600;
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
.time {
  margin-left: auto;
  font-family: var(--app-font-mono);
  color: var(--app-text-muted);
}
.msg {
  margin: 0;
  font-family: var(--app-font-mono);
  font-size: 11px;
  color: var(--app-text-secondary);
  word-break: break-word;
}
.empty {
  margin: 8px 0;
  text-align: center;
  font-size: 12px;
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
