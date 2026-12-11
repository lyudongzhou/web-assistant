<script setup lang="ts">
// 应用外壳：左侧导航 + 顶栏 + 内容区。
//
// 演示应用里它承担两件事：
//   1. 把「业务页面」与「演示页面」分开（验收室 / 容器演示归到「演示」分组）
//   2. 顶栏的登录态 = **宿主自己的** store —— 与助手无关，页面照常用 useAuthStore()
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/authStore'

interface NavItem {
  name: string
  label: string
  icon: 'grid' | 'users' | 'orders' | 'db' | 'sliders' | 'flask' | 'box'
}

const businessNav: NavItem[] = [
  { name: 'Dashboard', label: '工作台', icon: 'grid' },
  { name: 'UserList', label: '用户管理', icon: 'users' },
  { name: 'OrderList', label: '订单管理', icon: 'orders' },
  { name: 'DatasourceAdmin', label: '数据源管理', icon: 'db' },
  { name: 'Settings', label: '站点设置', icon: 'sliders' },
]

const demoNav: NavItem[] = [
  { name: 'Lab', label: '能力验收室', icon: 'flask' },
  { name: 'AssistantWc', label: '助手（容器模式）', icon: 'box' },
]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

/** 当前页是否命中该导航（用 route.name 比对，避免 :id 子路由把父项点亮） */
const isActive = (name: string): boolean => route.name === name

const userLabel = computed(() =>
  auth.user ? `${auth.user.name} · ${auth.user.role}` : '未登录',
)

const userInitial = computed(() => (auth.user?.name ? auth.user.name.slice(0, 1) : '?'))

function logout(): void {
  auth.logout()
  void router.push({ name: 'Login' })
}
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 7.5L12 3l8 4.5v9L12 21l-8-4.5v-9Z"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M12 12l8-4.5M12 12v9M12 12L4 7.5"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linejoin="round"
              opacity="0.7"
            />
          </svg>
        </span>
        <div class="brand-copy">
          <span class="brand-text">WebAssistant</span>
          <span class="brand-sub">AI-Native Console</span>
        </div>
      </div>

      <nav class="nav" aria-label="主导航">
        <p class="nav-group">业务工作台</p>
        <RouterLink
          v-for="item in businessNav"
          :key="item.name"
          class="nav-item"
          :class="{ active: isActive(item.name) }"
          :to="{ name: item.name }"
        >
          <span class="nav-icon" aria-hidden="true">
            <svg v-if="item.icon === 'grid'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></svg>
            <svg v-else-if="item.icon === 'users'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
            <svg v-else-if="item.icon === 'orders'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></svg>
            <svg v-else-if="item.icon === 'db'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" /><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" /></svg>
            <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
          </span>
          <span>{{ item.label }}</span>
        </RouterLink>

        <p class="nav-group">实验室与模式</p>
        <RouterLink
          v-for="item in demoNav"
          :key="item.name"
          class="nav-item"
          :class="{ active: isActive(item.name) }"
          :to="{ name: item.name }"
        >
          <span class="nav-icon" aria-hidden="true">
            <svg v-if="item.icon === 'flask'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" /><path d="M8.5 2h7" /><path d="M7 16h10" /></svg>
            <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>
          </span>
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-foot">
        <span class="foot-title">Host Direct Ready</span>
        <span class="foot-desc">右下角助手可直接驱动当前路由与表单预填</span>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <span class="route-pill">{{ route.path }}</span>
          <span class="muted">宿主路由直连 · 实时同步状态</span>
        </div>
        <div class="topbar-right">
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
          <div class="user-chip">
            <span class="avatar" aria-hidden="true">{{ userInitial }}</span>
            <span class="user">{{ userLabel }}</span>
          </div>
          <el-button v-if="auth.user" size="small" @click="logout">退出</el-button>
          <RouterLink v-else :to="{ name: 'Login' }">
            <el-button size="small" type="primary">去登录</el-button>
          </RouterLink>
        </div>
      </header>

      <main class="content">
        <div class="content-inner">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
}
.sidebar {
  width: var(--app-sidebar-width);
  flex: 0 0 var(--app-sidebar-width);
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--app-surface-glass);
  backdrop-filter: blur(20px) saturate(160%);
  border-right: 1px solid var(--app-border);
  padding: 18px 14px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 18px;
}
.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: #0f172a;
  color: #fff;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.2);
}
.brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.brand-text {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--app-text);
}
.brand-sub {
  font-size: 11px;
  color: var(--app-text-muted);
  margin-top: 2px;
}
.nav {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}
.nav-group {
  margin: 14px 10px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text-muted);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  color: var(--app-text-secondary);
  font-size: 13px;
  font-weight: 500;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s var(--app-ease);
}
.nav-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.72;
  transition: opacity 0.16s ease;
}
.nav-item:hover {
  background: rgba(15, 23, 42, 0.045);
  color: var(--app-text);
}
.nav-item:hover .nav-icon {
  opacity: 1;
}
.nav-item.active {
  background: var(--app-surface);
  color: var(--app-primary);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.07), 0 0 0 1px var(--app-border);
}
.nav-item.active .nav-icon {
  opacity: 1;
  color: var(--app-primary);
}
.sidebar-foot {
  margin-top: auto;
  padding: 12px;
  border-radius: var(--app-radius);
  background: rgba(15, 23, 42, 0.03);
  border: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.foot-title {
  font-family: var(--app-font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--app-text);
}
.foot-desc {
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-text-muted);
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  height: var(--app-topbar-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 0 var(--app-space-6);
  background: var(--app-surface-glass);
  backdrop-filter: blur(18px) saturate(160%);
  border-bottom: 1px solid var(--app-border);
}
.topbar-left,
.topbar-right {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}
.route-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  font-family: var(--app-font-mono);
  font-size: 12px;
  color: var(--app-text);
  box-shadow: var(--app-shadow-xs);
}
.github-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border-strong);
  color: var(--app-text);
  font-size: 12px;
  font-weight: 500;
  box-shadow: var(--app-shadow-xs);
  transition: transform 0.18s var(--app-ease), border-color 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
}
.github-btn:hover {
  transform: translateY(-1px);
  border-color: var(--app-text);
  color: var(--app-text);
  box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.16);
}
.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px 3px 4px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
}
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--app-primary-weak);
  color: var(--app-primary);
  font-size: 11px;
  font-weight: 700;
}
.user {
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-secondary);
}
.muted {
  font-size: 12px;
  color: var(--app-text-muted);
}
.content {
  flex: 1;
  padding: var(--app-space-6);
  width: 100%;
}
.content-inner {
  max-width: 1180px;
}
@media (max-width: 860px) {
  .sidebar {
    display: none;
  }
  .topbar,
  .content {
    padding-left: var(--app-space-4);
    padding-right: var(--app-space-4);
  }
}
</style>
