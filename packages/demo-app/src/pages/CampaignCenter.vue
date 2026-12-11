<template>
  <!-- @description 营销活动管理（标准 ToB 表格 + 抽屉形态）：默认展示活动列表 Table，点击「新建大促活动」或由 AI 调用 openCreateDrawer 弹出原生 el-drawer 并预填参数；发布由人工确认 -->
  <div class="campaign-page">
    <header class="head">
      <div>
        <div class="eyebrow">星河数码 · 营销活动中心</div>
        <h1>大促满减与定向发券</h1>
        <p class="sub">
          标准后台表格形态：手动需点击「新建活动」展开抽屉逐项填写；通过对话可跨页直接弹开抽屉并预填全部参数。
        </p>
      </div>
      <div class="head-actions">
        <el-input v-model="keyword" size="small" placeholder="搜索活动名称 / 类目" clearable style="width: 190px" />
        <el-button type="primary" size="small" @click="openEmptyDrawer">新建大促活动</el-button>
      </div>
    </header>

    <el-table :data="filteredCampaigns" border>
      <el-table-column prop="name" label="活动名称" min-width="190" />
      <el-table-column prop="category" label="适用类目" width="110" />
      <el-table-column label="优惠力度" width="135">
        <template #default="{ row }">满 ¥{{ row.threshold }} 减 ¥{{ row.discount }}</template>
      </el-table-column>
      <el-table-column label="预算上限" width="115">
        <template #default="{ row }">¥{{ row.budget.toLocaleString() }}</template>
      </el-table-column>
      <el-table-column label="每人限领" width="95">
        <template #default="{ row }">{{ row.perUserLimit }} 张</template>
      </el-table-column>
      <el-table-column label="叠加会员价" width="105">
        <template #default="{ row }">
          <el-tag :type="row.stackableWithVip ? 'warning' : 'info'" size="small">
            {{ row.stackableWithVip ? '允许叠加' : '不叠加' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="notifyChannel" label="通知渠道" width="120" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }"><el-tag type="success" size="small">{{ row.status }}</el-tag></template>
      </el-table-column>
    </el-table>

    <!-- 老项目原生抽屉（不解套也能被 AI 跨页直接唤起并预填） -->
    <el-drawer v-model="drawerOpen" title="新建大促满减活动" size="460px" destroy-on-close>
      <div v-if="prefillHint" class="ai-banner">
        <span class="ai-badge">AI 已预填</span>
        <span>{{ prefillHint }}</span>
      </div>

      <el-form label-position="top" size="small" :class="{ 'ai-glow': Boolean(prefillHint) }">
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
        <div class="row-2">
          <el-form-item label="活动预算上限 (¥)">
            <el-input-number v-model="form.budget" :min="1000" :max="1000000" :step="5000" style="width: 100%" />
          </el-form-item>
          <el-form-item label="每人限领 (张)">
            <el-input-number v-model="form.perUserLimit" :min="1" :max="20" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="是否与黑金会员折扣叠加">
          <el-switch v-model="form.stackableWithVip" active-text="允许叠加" inactive-text="不叠加（防亏本）" />
        </el-form-item>
        <el-form-item label="活动开始通知渠道">
          <el-select v-model="form.notifyChannel" style="width: 100%" placeholder="请选择通知渠道">
            <el-option label="短信通知" value="短信" />
            <el-option label="App 站内信" value="站内信" />
            <el-option label="微信服务通知" value="微信服务通知" />
          </el-select>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="drawerOpen = false">取消</el-button>
        <el-button type="primary" @click="publishCampaign">确认发布活动</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { loadCampaigns, saveCampaigns, type RetailCampaign } from '../data/retailData'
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
import { openThemeCustomizer, setTheme, type ThemeState } from '../stores/themeStore'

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
const keyword = ref('')
const drawerOpen = ref(false)
const prefillHint = ref('')

const filteredCampaigns = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return campaigns.value
  return campaigns.value.filter(
    (c) => c.name.toLowerCase().includes(kw) || c.category.toLowerCase().includes(kw),
  )
})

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

function openEmptyDrawer(): void {
  prefillHint.value = ''
  Object.assign(form, {
    name: '',
    category: '音频耳机',
    threshold: 300,
    discount: 50,
    perUserLimit: 2,
    budget: 50000,
    stackableWithVip: false,
    notifyChannel: '',
  })
  drawerOpen.value = true
}

// 写操作：不放进 defineExpose，永远由人工点确认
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
  drawerOpen.value = false
  prefillHint.value = ''
  ElMessage.success(`活动「${created.name}」已正式发布！`)
  reportData('campaign-published', created)
  reportSummary()
}

/** 打开页面原生的「新建大促活动」抽屉并预填全部参数（不代点发布） */
function openCreateDrawer(preset: CampaignPreset = {}) {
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
  prefillHint.value = '请核对预算上限、叠加规则与通知渠道，确认后点击「确认发布活动」。'
  drawerOpen.value = true
  return { ui: 'campaign-drawer', open: true, form: { ...form } }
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
  openCreateDrawer,
  getSummary,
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

watch(domainMutationVersion, () => {
  campaigns.value = loadCampaigns()
  reportSummary()
})

onMounted(() => reportSummary())
</script>

<style scoped>
.campaign-page {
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
  align-items: center;
  gap: 10px;
}
.ai-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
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
.ai-glow {
  padding: 12px;
  border-radius: var(--app-radius);
  background: rgba(37, 99, 235, 0.03);
  border: 1px solid rgba(37, 99, 235, 0.2);
}
.row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
</style>
