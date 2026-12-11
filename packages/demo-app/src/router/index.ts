// 宿主路由表：产品介绍首页（/）+ 4 个零门槛电商业务页面（同时支持温和升级与颠覆升级双模式）。
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '../stores/authStore'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../pages/Home.vue'),
    meta: { title: '意图首页' },
  },
  {
    path: '/concept',
    name: 'ConceptStudio',
    component: () => import('../pages/ConceptStudio.vue'),
    meta: { title: '核心概念' },
  },
  {
    path: '/docs',
    name: 'UsageDocs',
    component: () => import('../pages/UsageDocs.vue'),
    meta: { title: '用法指南' },
  },
  {
    path: '/playground',
    name: 'PlaygroundHub',
    component: () => import('../pages/PlaygroundHub.vue'),
    meta: { title: '在线实战' },
  },
  // —— 核心演示页（在 manifest 中）——
  {
    path: '/overview',
    name: 'StoreOverview',
    component: () => import('../pages/StoreOverview.vue'),
    meta: { title: '经营总览' },
  },
  {
    path: '/campaigns',
    name: 'CampaignCenter',
    component: () => import('../pages/CampaignCenter.vue'),
    meta: { title: '营销活动' },
  },
  {
    path: '/products',
    name: 'ProductList',
    component: () => import('../pages/ProductList.vue'),
    meta: { title: '商品库存' },
  },
  {
    path: '/orders',
    name: 'StoreOrders',
    component: () => import('../pages/StoreOrders.vue'),
    meta: { title: '订单售后' },
  },
  // —— 保留路由 ——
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
]

export const router = createRouter({ history: createWebHashHistory(), routes })

router.beforeEach((to) => {
  if (!to.meta.requiresAuth) return true
  const auth = useAuthStore()
  if (auth.token) return true
  return { name: 'Login', query: { redirect: to.fullPath } }
})

export default router
