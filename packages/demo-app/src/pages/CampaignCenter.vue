<template>
  <!-- @description 营销活动配置中心（配置扁平化）：包含大促满减活动配置（3 大分组 10 项复杂规则：满减门槛、适用类目、预算上限、限购、是否叠加会员价、触达渠道）与已发布活动列表；AI 仅预填，最终发布由人工确认 -->
  <div class="campaign-page">
    <header class="head">
      <div>
        <div class="eyebrow">配置扁平化 · 营销活动中心</div>
        <h1>大促满减与定向发券配置</h1>
        <p class="sub">
          传统做法要手填 3 组共 10 项优惠规则；直接对助手说出促销目标，AI 追问缺失渠道后一次性预填，由你核对发布。
        </p>
      </div>
    </header>

    <div v-if="prefillHint" class="ai-banner">
      <span class="ai-badge">AI 已预填活动配置</span>
      <span>{{ prefillHint }}</span>
    </div>

    <div class="form-grid" :class="{ 'ai-glow': Boolean(prefillHint) }">
      <section class="group-card">
        <h3>1. 活动基础与满减力度</h3>
        <el-form label-position="top" size="small">
          <el-form-item label="活动名称">
            <el-input v-model="form.name" placeholder="如：周末耳机满 300 减 50 大促" />
          </el-form-item>
          <el-form-item label="适用商品类目">
            <el-select v-model="form.category" style="width: 100%">
              <el-option label="音频耳机" value="音频耳机" />
              <el-option label="键鼠外设" value="键鼠外设" />
              <el-option label="移动电源" value="移动电源" />
              <el-option label="全店通用" value="全店通用" />
            </el-select>
          </el-form-item>
          <div class="row-2">
            <el-form-item label="满减门槛 (¥)">
              <el-input-number v-model="form.threshold" :min="10" :max="10000" :step="50" style="width: 100%" />
            </el-form-item>
            <el-form-item label="立减金额 (¥)">
              <el-input-number v-model="form.discount" :min="1" :max="5000" :step="10" style="width: 100%" />
            </el-form-item>
          </div>
        </el-form>
      </section>

      <section class="group-card">
        <h3>2. 预算风控与叠加规则</h3>
        <el-form label-position="top" size="small">
          <div class="row-2">
            <el-form-item label="活动总预算上限 (¥)">
              <el-input-number v-model="form.budget" :min="1000" :max="1000000" :step="5000" style="width: 100%" />
            </el-form-item>
            <el-form-item label="每人限领 (张)">
              <el-input-number v-model="form.perUserLimit" :min="1" :max="20" style="width: 100%" />
            </el-form-item>
          </div>
          <el-form-item label="是否与黑金会员折扣叠加">
            <el-switch v-model="form.stackableWithVip" active-text="允许叠加" inactive-text="不叠加（防亏本）" />
          </el-form-item>
        </el-form>
      </section>

      <section class="group-card">
        <h3>3. 客户触达渠道</h3>
        <el-form label-position="top" size="small">
          <el-form-item label="活动开始通知方式">
            <el-select v-model="form.notifyChannel" style="width: 100%" placeholder="请选择通知渠道">
              <el-option label="短信通知" value="短信" />
              <el-option label="App 站内信" value="站内信" />
              <el-option label="微信服务通知" value="微信服务通知" />
            </el-select>
          </el-form-item>
          <p class="tip">
            涉及真金白银的促销预算，AI 只负责翻译与预填，绝不自动上线；请核对满减力度与叠加开关后再发布。
          </p>
        </el-form>
      </section>
    </div>

    <div class="submit-bar">
      <span class="hint">安全边界：点击发布后活动才会真正生效</span>
      <el-button type="primary" @click="publishCampaign">确认发布活动</el-button>
    </div>

    <h3 class="list-title">已发布的营销活动（{{ campaigns.length }}）</h3>
    <el-table :data="campaigns" border size="small">
      <el-table-column prop="name" label="活动名称" min-width="180" />
      <el-table-column prop="category" label="适用类目" width="110" />
      <el-table-column label="优惠力度" width="130">
        <template #default="{ row }">满 ¥{{ row.threshold }} 减 ¥{{ row.discount }}</template>
      </el-table-column>
      <el-table-column label="预算上限" width="110">
        <template #default="{ row }">¥{{ row.budget.toLocaleString() }}</template>
      </el-table-column>
      <el-table-column label="每人限领" width="90">
        <template #default="{ row }">{{ row.perUserLimit }} 张</template>
      </el-table-column>
      <el-table-column label="叠加会员价" width="100">
        <template #default="{ row }">
          <el-tag :type="row.stackableWithVip ? 'warning' : 'info'" size="small">
            {{ row.stackableWithVip ? '叠加' : '不叠加' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="notifyChannel" label="通知渠道" width="115" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }"><el-tag type="success" size="small">{{ row.status }}</el-tag></template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { loadCampaigns, saveCampaigns, type RetailCampaign } from '../data/retailData'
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

export interface CampaignPreset {
  name?: string
  category?: string
  threshold?: number
  discount?: number
  perUserLimit?: number
  budget?: number
  stackableWithVip?: boolean
  notifyChannel?: '短信' | '站内信' | '微信服务通知'
}

const campaigns = ref<RetailCampaign[]>(loadCampaigns())
const prefillHint = ref('')

const form = reactive<{
  name: string
  category: string
  threshold: number
  discount: number
  perUserLimit: number
  budget: number
  stackableWithVip: boolean
  notifyChannel: '短信' | '站内信' | '微信服务通知' | ''
}>({
  name: '',
  category: '音频耳机',
  threshold: 300,
  discount: 50,
  perUserLimit: 2,
  budget: 50000,
  stackableWithVip: false,
  notifyChannel: '',
})

function reportSummary(): void {
  reportData('campaign-center', {
    campaignsCount: campaigns.value.length,
    campaigns: campaigns.value,
  })
}

// 写操作：不放进 defineExpose，永远由用户在页面上点击确认
function publishCampaign(): void {
  if (!form.name.trim()) {
    ElMessage.warning('请填写活动名称')
    return
  }
  if (!form.notifyChannel) {
    ElMessage.warning('请选择活动通知渠道')
    return
  }
  const created: RetailCampaign = {
    id: `cmp-${Date.now().toString(36)}`,
    name: form.name.trim(),
    category: form.category,
    threshold: form.threshold,
    discount: form.discount,
    perUserLimit: form.perUserLimit,
    budget: form.budget,
    stackableWithVip: form.stackableWithVip,
    notifyChannel: form.notifyChannel,
    status: '进行中',
  }
  campaigns.value = [created, ...campaigns.value]
  saveCampaigns(campaigns.value)
  prefillHint.value = ''
  ElMessage.success(`活动「${created.name}」已正式发布！`)
  reportData('campaign-published', created)
  reportSummary()
}

/** 一次性预填 3 大分组的营销活动参数（不代点发布） */
function prefillCampaign(preset: CampaignPreset = {}) {
  Object.assign(form, {
    name: preset.name ?? '周末耳机满 300 减 50 大促',
    category: preset.category ?? '音频耳机',
    threshold: preset.threshold ?? 300,
    discount: preset.discount ?? 50,
    perUserLimit: preset.perUserLimit ?? 2,
    budget: preset.budget ?? 50000,
    stackableWithVip: preset.stackableWithVip ?? false,
    notifyChannel: preset.notifyChannel ?? '微信服务通知',
  })
  prefillHint.value = '已将你的大促想法翻译为完整规则，请核对预算与叠加开关后点击「确认发布活动」。'
  return { prefilled: true, form: { ...form } }
}

function getSummary() {
  reportSummary()
  return { campaignsCount: campaigns.value.length, campaigns: campaigns.value }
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
  prefillCampaign,
  getSummary,
  openOverlay: openChildOverlay,
  updateOverlay: updateChildOverlay,
  closeOverlay: closeChildOverlay,
  listOverlays: listChildOverlays,
  setLayoutMode,
})

onMounted(() => reportSummary())
</script>

<style scoped>
.campaign-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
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
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  border-radius: var(--app-radius-lg);
  transition: box-shadow 0.25s ease;
}
.form-grid.ai-glow {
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
}
.row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.tip {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--app-text-muted);
}
.submit-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--app-radius);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
}
.hint {
  font-size: 12px;
  color: var(--app-text-muted);
}
.list-title {
  margin: 6px 0 0;
  font-size: 15px;
  font-weight: 600;
}
@media (max-width: 960px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
