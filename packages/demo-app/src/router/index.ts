// 宿主路由表：极简意图首页（/）+ 两大核心展示面（配置扁平化 /config、展示扁平化 /insights）。
// 其余旧验收页保留路由以便兼容，但不在主导航暴露。
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '../stores/authStore'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../pages/Home.vue'),
    meta: { title: '首页' },
  },
  // —— 核心演示页（在 manifest 中）——
  {
    path: '/config',
    name: 'ConfigCenter',
    component: () => import('../pages/ConfigCenter.vue'),
    meta: { title: '配置中心' },
  },
  {
    path: '/insights',
    name: 'InsightsView',
    component: () => import('../pages/InsightsView.vue'),
    meta: { title: '全景诊断' },
  },
  // —— 保留路由（供内部验收或直链访问）——
  {
    path: '/login',
    name: 'Login',
    component: () => import('../pages/Login.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/assistant',
    name: 'AssistantWc',
    component: () => import('../pages/AssistantWc.vue'),
    meta: { title: '助手（容器模式）', waSurface: 'container' },
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('../pages/Dashboard.vue'),
    meta: { title: '工作台' },
  },
  {
    path: '/users',
    name: 'UserList',
    component: () => import('../pages/UserList.vue'),
    meta: { title: '用户管理' },
  },
  {
    path: '/users/:id',
    name: 'UserDetail',
    component: () => import('../pages/UserDetail.vue'),
    meta: { title: '用户详情' },
  },
  {
    path: '/orders',
    name: 'OrderList',
    component: () => import('../pages/OrderList.vue'),
    meta: { title: '订单管理' },
  },
  {
    path: '/datasources',
    name: 'DatasourceAdmin',
    component: () => import('../pages/DatasourceAdmin.vue'),
    meta: { title: '数据源管理' },
  },
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../pages/Settings.vue'),
    meta: { title: '站点设置', requiresAuth: true },
  },
]

export const router = createRouter({ history: createWebHashHistory(), routes })

router.beforeEach((to) => {
  if (!to.meta.requiresAuth) return true
  const auth = useAuthStore()
  if (auth.token) return true
  return { name: 'Login', query: { redirect: to.fullPath } }
})

export default router
