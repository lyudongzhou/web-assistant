<script setup lang="ts">
// 极简空间外壳：彻底取消传统左侧菜单，只保留一条通透悬浮顶栏 + 多浮层子 MCP 容器。
import { computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import OverlayHost from '../components/OverlayHost.vue'
import { setFocus, setStageMeta } from '../mcp/overlayStore'

const route = useRoute()
const isHome = computed(() => route.name === 'Home')
const currentTitle = computed(() => (typeof route.meta?.title === 'string' ? route.meta.title : ''))

watch(
  () => [route.name, route.meta?.title] as const,
  ([name, title]) => {
    const tagMap: Record<string, string> = {
      Home: 'home',
      ConfigCenter: 'config-center',
      InsightsView: 'insights-view',
    }
    const tag = typeof name === 'string' ? tagMap[name] ?? name.toLowerCase() : 'home'
    setStageMeta(tag, typeof title === 'string' ? title : '首页')
  },
  { immediate: true },
)
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="topbar-left">
        <RouterLink class="brand" :to="{ name: 'Home' }">
          <span class="brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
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
                opacity="0.72"
              />
            </svg>
          </span>
          <span class="brand-text">WebAssistant</span>
        </RouterLink>

        <template v-if="!isHome">
          <span class="sep" aria-hidden="true">/</span>
          <RouterLink class="back-pill" :to="{ name: 'Home' }">← 返回首页</RouterLink>
          <span v-if="currentTitle" class="page-pill">{{ currentTitle }}</span>
        </template>
      </div>

      <div class="topbar-right">
        <nav class="quick-nav" aria-label="视图直达（对比传统入口）">
          <RouterLink
            class="nav-pill"
            :class="{ active: route.name === 'ConfigCenter' }"
            :to="{ name: 'ConfigCenter' }"
          >
            配置中心
          </RouterLink>
          <RouterLink
            class="nav-pill"
            :class="{ active: route.name === 'InsightsView' }"
            :to="{ name: 'InsightsView' }"
          >
            全景诊断
          </RouterLink>
        </nav>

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

    <OverlayHost />
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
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
  gap: 16px;
  padding: 0 28px;
  background: rgba(246, 247, 249, 0.76);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-bottom: 1px solid var(--app-border);
}
.topbar-left,
.topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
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
  background: #0f172a;
  color: #fff;
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.18);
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
  background: rgba(15, 23, 42, 0.04);
  transition: background 0.16s ease, color 0.16s ease;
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
.quick-nav {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.045);
  border: 1px solid var(--app-border);
}
.nav-pill {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--app-text-secondary);
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.nav-pill:hover {
  color: var(--app-text);
}
.nav-pill.active {
  background: var(--app-surface);
  color: var(--app-text);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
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
  transition: transform 0.18s var(--app-ease), border-color 0.18s ease, box-shadow 0.18s ease;
}
.github-btn:hover {
  transform: translateY(-1px);
  border-color: var(--app-text);
  box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.16);
}
.content {
  flex: 1;
  width: 100%;
  padding: 28px 28px 96px;
}
.content.is-home {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 24px 88px;
}
.content-inner {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
}
@media (max-width: 720px) {
  .topbar {
    padding: 0 14px;
  }
  .quick-nav {
    display: none;
  }
  .content {
    padding: 18px 14px 88px;
  }
}
</style>
