<script setup lang="ts">
// Shell Ambient MCP（应用外壳）：同一套业务页面，支持两种升级形态实时对比：
//   - gentle（温和升级）：经典「左 Menu + 上 Title + 中 Main」，仅加一个右下角 AI 对话框
//   - disruptive（颠覆升级）：无左侧 Menu，极简意图首页 + 去噪聚焦 + 多浮层子 MCP
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import OverlayHost from '../components/OverlayHost.vue'
import HomeCanvasBg from '../components/HomeCanvasBg.vue'
import ThemeCustomizer from '../components/ThemeCustomizer.vue'
import ThemeOverlayForm from '../components/ThemeOverlayForm.vue'
import {
  closeOverlay,
  listOverlays,
  openOverlay,
  overlays,
  setFocus,
  setStageMeta,
  switchLayoutMode,
  updateOverlay,
  type OpenOverlayInput,
} from '../mcp/overlayStore'
import { registerOverlayRenderer } from '../mcp/overlayRegistry'
import { openThemeCustomizer, registerThemeOverlayOpener, setTheme, type ThemeState } from '../stores/themeStore'
import { assistantSidebarPinned, upgradeMode, type UpgradeMode } from '../stores/uiMode'

// 通过插件化注册表挂载「外观定制」子 MCP 浮层（本身即演示如何零侵入扩展新浮层类型）
registerOverlayRenderer('theme-customizer', ThemeOverlayForm)
registerThemeOverlayOpener((open = true) => {
  if (open) {
    openOverlay({ kind: 'theme-customizer' })
  } else {
    const existing = overlays.find((ov) => ov.kind === 'theme-customizer')
    if (existing) closeOverlay(existing.instanceId)
  }
})

const route = useRoute()
const mobileMenuOpen = ref(false)
watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false
  },
)

const isGentle = computed(() => upgradeMode.value === 'gentle')
const isHome = computed(() => route.name === 'Home')
const isPlaygroundArea = computed(() =>
  ['PlaygroundHub', 'StoreOverview', 'CampaignCenter', 'ProductList', 'StoreOrders'].includes(
    String(route.name ?? ''),
  ),
)
const showGentleSidebar = computed(() => isGentle.value && isPlaygroundArea.value)
const currentTitle = computed(() => (typeof route.meta?.title === 'string' ? route.meta.title : '意图首页'))

const menuItems = [
  { name: 'StoreOverview', label: '经营总览', icon: 'grid' },
  { name: 'CampaignCenter', label: '营销活动', icon: 'spark' },
  { name: 'ProductList', label: '商品库存', icon: 'box' },
  { name: 'StoreOrders', label: '订单售后', icon: 'orders' },
] as const

function onToggleMode(next: UpgradeMode): void {
  if (upgradeMode.value === next) return
  switchLayoutMode(next)
}

watch(
  () => [route.name, route.meta?.title] as const,
  ([name, title]) => {
    const tagMap: Record<string, string> = {
      Home: 'home-workbench',
      ConceptStudio: 'concept-studio',
      UsageDocs: 'usage-docs',
      PlaygroundHub: 'playground-hub',
      StoreOverview: 'store-overview',
      CampaignCenter: 'campaign-center',
      ProductList: 'product-list',
      StoreOrders: 'store-orders',
    }
    const tag = typeof name === 'string' ? tagMap[name] ?? name.toLowerCase() : 'home-workbench'
    setStageMeta(tag, typeof title === 'string' ? title : '意图首页')
  },
  { immediate: true },
)

// 全局 Shell Ambient MCP 唯一声明处（wc.pages.json 的 shell.component 指向本文件，任意页面均可直接调用）
defineExpose({
  /**
   * 打开独立子 MCP 浮层（颠覆模式下原地弹出，不跳转页面；theme-customizer 任意模式可开）
   * @wa-policy confirm
   */
  openOverlay: (input: OpenOverlayInput) => openOverlay(input),
  /**
   * 更新指定或当前焦点的子 MCP 浮层
   * @wa-policy auto
   */
  updateOverlay: (instanceId: string | undefined, patch: Record<string, unknown>) =>
    updateOverlay(instanceId, patch),
  /**
   * 关闭指定或当前焦点的子 MCP 浮层
   * @wa-policy auto
   */
  closeOverlay: (instanceId?: string) => closeOverlay(instanceId),
  /**
   * 列出当前所有已打开的子 MCP 浮层与焦点状态
   * @wa-policy read
   */
  listOverlays: () => listOverlays(),
  /**
   * 切换温和升级（gentle）或颠覆升级（disruptive）模式
   * @wa-policy auto
   */
  setLayoutMode: (mode: UpgradeMode) => switchLayoutMode(mode),
  /**
   * 切换 Dock 与浮层的主题预设、浮层独立皮肤、圆角或宽度
   * @wa-policy auto
   */
  setTheme: (patch: Partial<ThemeState> & { reset?: boolean }) => setTheme(patch),
  /**
   * 打开或关闭外观定制子 MCP 浮层
   * @wa-policy auto
   */
  openThemeCustomizer: (open?: boolean) => openThemeCustomizer(open),
})
</script>

<template>
  <div
    class="shell"
    :class="[showGentleSidebar ? 'gentle' : 'disruptive', { 'has-right-sidebar': assistantSidebarPinned }]"
  >
    <!-- 全局常驻 Canvas 动效层：首页 full 饱满呈现，内页平滑过渡为 subtle 克制氛围，切页不闪烁 -->
    <HomeCanvasBg :intensity="isHome ? 'full' : 'subtle'" />

    <!-- 移动端温和模式抽屉遮罩 -->
    <div
      v-if="showGentleSidebar && mobileMenuOpen"
      class="mobile-backdrop"
      @click="mobileMenuOpen = false"
    ></div>

    <!-- 温和升级模式（仅在实战业务区）：经典左侧导航菜单（左 Menu，手机端可滑出抽屉） -->
    <aside
      v-if="showGentleSidebar"
      class="sidebar"
      :class="{ 'mobile-open': mobileMenuOpen }"
      aria-label="传统后台主菜单"
    >
      <RouterLink class="side-brand" :to="{ name: 'PlaygroundHub' }">
        <span class="brand-mark" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="M4 7.5L12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
            <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" opacity="0.72" />
          </svg>
        </span>
        <div class="side-brand-copy">
          <strong>星河数码后台</strong>
          <span>温和升级 · 传统布局</span>
        </div>
      </RouterLink>

      <nav class="side-nav">
        <p class="side-group">店铺运营</p>
        <RouterLink
          v-for="item in menuItems"
          :key="item.name"
          class="side-item"
          :class="{ active: route.name === item.name }"
          :to="{ name: item.name }"
        >
          <span class="side-icon" aria-hidden="true">
            <svg v-if="item.icon === 'grid'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></svg>
            <svg v-else-if="item.icon === 'spark'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3Z" /></svg>
            <svg v-else-if="item.icon === 'box'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>
            <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></svg>
          </span>
          <span>{{ item.label }}</span>
        </RouterLink>

        <p class="side-group">实战与首页</p>
        <RouterLink class="side-item" :class="{ active: route.name === 'PlaygroundHub' }" :to="{ name: 'PlaygroundHub' }">
          <span class="side-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3" /></svg>
          </span>
          <span>实战剧本入口</span>
        </RouterLink>
        <RouterLink class="side-item" :to="{ name: 'Home' }">
          <span class="side-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" /></svg>
          </span>
          <span>返回意图首页</span>
        </RouterLink>
      </nav>

      <div class="side-foot">
        <span class="side-foot-k">温和升级模式</span>
        <span class="side-foot-v">保留原有左菜单与原生弹窗，仅挂接右下角 AI 对话框，老项目零重构上线。</span>
      </div>
    </aside>

    <div class="workspace">
      <header class="topbar" :class="{ 'is-home': isHome }">
        <div class="topbar-left">
          <template v-if="showGentleSidebar">
            <button
              type="button"
              class="mobile-menu-btn"
              aria-label="打开菜单"
              @click="mobileMenuOpen = !mobileMenuOpen"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <h2 class="topbar-title">{{ currentTitle }}</h2>
            <span class="topbar-sub">左 Menu + 上 Title + 中 Main · 仅加 AI 对话框</span>
          </template>
          <template v-else>
            <RouterLink class="brand" :to="{ name: 'Home' }">
              <span class="brand-mark" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  <path d="M4 7.5L12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                  <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" opacity="0.72" />
                </svg>
              </span>
              <span class="brand-text" :class="{ 'hide-mobile': !isHome }">WebAssistant</span>
            </RouterLink>
            <template v-if="!isHome">
              <span class="sep" aria-hidden="true">/</span>
              <RouterLink class="back-pill" :to="{ name: 'Home' }">← 首页</RouterLink>
              <span class="page-pill">{{ currentTitle }}</span>
            </template>
          </template>
        </div>

        <div class="topbar-right">
          <!-- 仅在实战工作台区域显示双升级模式实时切换器 -->
          <div v-if="isPlaygroundArea" class="mode-switch" role="group" aria-label="升级模式切换">
            <button
              type="button"
              class="mode-btn"
              :class="{ active: isGentle }"
              @click="onToggleMode('gentle')"
            >
              温和<span class="mode-suffix">升级（左菜单）</span>
            </button>
            <button
              type="button"
              class="mode-btn"
              :class="{ active: !isGentle }"
              @click="onToggleMode('disruptive')"
            >
              颠覆<span class="mode-suffix">升级（无菜单）</span>
            </button>
          </div>

          <ThemeCustomizer />

          <a
            class="skill-btn"
            href="/skills/webassistant-integration/SKILL.md"
            download="SKILL.md"
            title="下载 Agent Skill（集成到 Claude Code / Cursor / Antigravity / Codex）"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>下载 Skill</span>
          </a>

          <a
            class="github-btn"
            href="https://github.com/lyudongzhou/web-assistant"
            target="_blank"
            rel="noopener noreferrer"
            title="在 GitHub 上查看源码"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
              />
            </svg>
            <span>GitHub</span>
          </a>
        </div>
      </header>

      <main class="content" :class="{ 'is-home': isHome }" @mousedown="setFocus('stage')">
        <div class="content-inner">
          <slot />
        </div>
      </main>
    </div>

    <OverlayHost />
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  display: flex;
  transition: padding-right 0.22s var(--app-ease, ease);
}
.shell.has-right-sidebar {
  padding-right: var(--wa-sidebar-width, 400px);
}
@media (max-width: 1024px) {
  .shell.has-right-sidebar {
    padding-right: 0;
  }
}
.sidebar {
  width: 232px;
  flex: 0 0 232px;
  position: sticky;
  top: 0;
  z-index: 2;
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 16px 12px;
  background: rgba(255, 255, 255, 0.84);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-right: 1px solid var(--app-border);
}
.side-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 18px;
  color: var(--app-text);
}
.side-brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.side-brand-copy strong {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.side-brand-copy span {
  font-size: 11px;
  color: var(--app-text-muted);
}
.side-nav {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}
.side-group {
  margin: 12px 10px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  letter-spacing: 0.04em;
}
.side-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 9px;
  color: var(--app-text-secondary);
  font-size: 13px;
  font-weight: 500;
  transition: background 0.16s ease, color 0.16s ease;
}
.side-icon {
  display: inline-flex;
  opacity: 0.72;
}
.side-item:hover {
  background: rgba(15, 23, 42, 0.045);
  color: var(--app-text);
}
.side-item.active {
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-weight: 600;
}
.side-item.active .side-icon {
  opacity: 1;
}
.side-foot {
  margin-top: auto;
  padding: 12px;
  border-radius: 12px;
  background: var(--app-surface-subtle);
  border: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.side-foot-k {
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text);
}
.side-foot-v {
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-text-muted);
}
.workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 26px;
  background: rgba(246, 247, 249, 0.72);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-bottom: 1px solid var(--app-border);
  transition: background 0.25s ease, border-color 0.25s ease;
}
.topbar.is-home {
  background: rgba(255, 255, 255, 0.45);
  border-bottom-color: rgba(15, 23, 42, 0.045);
}
.topbar-left,
.topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.topbar-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.topbar-sub {
  font-size: 12px;
  color: var(--app-text-muted);
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--app-text);
}
.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: linear-gradient(135deg, #0f172a 0%, #2563eb 100%);
  color: #fff;
  box-shadow: 0 4px 12px -2px rgba(37, 99, 235, 0.34);
}
.brand-text {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.sep {
  color: var(--app-border-strong);
  font-size: 13px;
}
.back-pill {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-secondary);
  background: rgba(15, 23, 42, 0.045);
}
.back-pill:hover {
  background: rgba(15, 23, 42, 0.08);
  color: var(--app-text);
}
.page-pill {
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text);
}
.mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  border: 1px solid var(--app-border);
}
.mode-btn {
  border: 0;
  border-radius: 999px;
  padding: 5px 12px;
  background: transparent;
  color: var(--app-text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}
.mode-btn:hover {
  color: var(--app-text);
}
.mode-btn.active {
  background: var(--app-surface);
  color: var(--app-primary);
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.1);
}
.skill-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(37, 99, 235, 0.24);
  background: rgba(37, 99, 235, 0.08);
  color: var(--app-primary);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.skill-btn:hover {
  background: var(--app-primary);
  border-color: var(--app-primary);
  color: #ffffff;
  transform: translateY(-1px);
}
.github-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border-strong);
  color: var(--app-text);
  font-size: 12px;
  font-weight: 500;
  box-shadow: var(--app-shadow-xs);
  transition: transform 0.18s var(--app-ease), border-color 0.18s ease;
}
.github-btn:hover {
  transform: translateY(-1px);
  border-color: var(--app-text);
}
.content {
  flex: 1;
  width: 100%;
  padding: 26px 28px 96px;
}
.content.is-home {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px 24px 88px;
}
.content-inner {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
}
.mobile-backdrop {
  display: none;
}
.mobile-menu-btn {
  display: none;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text);
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex: 0 0 auto;
}
@media (max-width: 860px) {
  .mobile-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgba(15, 23, 42, 0.36);
    backdrop-filter: blur(4px);
  }
  .mobile-menu-btn {
    display: inline-flex;
  }
  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 60;
    transform: translateX(-100%);
    transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
    box-shadow: 16px 0 40px -12px rgba(15, 23, 42, 0.22);
  }
  .sidebar.mobile-open {
    transform: translateX(0);
  }
  .topbar-sub,
  .sep,
  .page-pill,
  .mode-suffix,
  .brand-text.hide-mobile,
  .skill-btn span,
  .github-btn span {
    display: none;
  }
  .topbar {
    height: 54px;
    padding: 0 12px;
    gap: 8px;
  }
  .topbar-left,
  .topbar-right {
    gap: 6px;
  }
  .topbar-title {
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 112px;
  }
  .mode-btn {
    padding: 4px 10px;
    font-size: 11.5px;
  }
  .skill-btn,
  .github-btn {
    padding: 6px 8px;
  }
  .content {
    padding: 16px 12px 92px;
  }
  .content.is-home {
    padding: 14px 12px 84px;
    align-items: flex-start;
  }
}
</style>
