// 宿主直连渲染面（用法 B）：agent 的导航落到宿主真实路由（vue-router v4/v5 或自定义 HostRouterAdapter）。
//
// 与 container 模式（WC）的分工差异：
//   - 不出 bundle、不注册自定义元素、不 patch 容器、不做样式隔离
//   - 默认通过 createVueRouterAdapter(router) 适配 vue-router（支持 name 优先 + 无 name 路由 path 兜底）
//   - 也可传入自定义 routerAdapter + pageRegistry，适配 Framework7 / Tab 路由 / 微前端等非 vue-router 宿主
//   - props 只能走旁路（真实 router 承载不了对象）：写进浅响应式的 pageProps，
//     页面用 `useRuntimeServices().pageProps` 读
//   - 历史委托宿主（adapter.history）：真实 URL 是最终裁决
//   - emit 无法自动捕获（没有 CE 边界）→ 页面显式 `useRuntimeServices().emit()`
import { shallowReactive, nextTick, type App } from 'vue'
import type { Router } from 'vue-router'
import type {
  HostSurface,
  HostSurfaceRuntimeApi,
  NavigationTarget,
  RouterBridge,
  RuntimeRoute,
  RuntimeView,
} from '@webassistant/wc-runtime-core'
import { createRuntimeContext, RUNTIME_CONTEXT_KEY } from './context.js'
import {
  createVueRouterAdapter,
  matchCatalogRoute,
  type HostRouterAdapter,
  type HostRouterLocation,
  type PageExposeRegistry,
} from './hostRouterAdapter.js'

export interface VueHostSurfaceOptions {
  /** 宿主的真实 vue-router（v4 / v5，web / hash 历史都行）；与 routerAdapter 二选一 */
  router?: Router
  /** 自定义宿主路由适配器（用于 Framework7、无路由 Tab、微前端等非 vue-router 宿主）；与 router 二选一 */
  routerAdapter?: HostRouterAdapter
  /**
   * 可选页面能力注册表：供无 vue-router matched.instances 的宿主（如 Framework7）
   * 在页面 onMounted 时手动登记暴露方法；若与 adapter.getPageExposed 同时存在，会合并并以注册表优先。
   */
  pageRegistry?: PageExposeRegistry
  /**
   * 宿主 app：给了就把 runtime context `provide` 进去（`useRuntimeServices()` 由 null 变可用）。
   * 注意只 provide `RUNTIME_CONTEXT_KEY`，**不覆盖**宿主的 `$tt` / `$t` 全局属性。
   */
  app?: App
  /** 是否把直传 props 走响应式旁路下发（缺省 true；页面读 `useRuntimeServices().pageProps`） */
  passProps?: boolean
  /**
   * 自定义全局 Shell Ambient MCP 方法表（或 getter）：
   * 任意页面均可直接通过 `call_page_method` 调用，不必在每个业务页重复 defineExpose；
   * 若当前页暴露了同名方法，以当前页优先。
   */
  shellMethods?: Record<string, unknown> | (() => Record<string, unknown> | null | undefined)
}

export interface VueHostSurface extends HostSurface {
  /** 旁路 props（浅响应式；与 provide 给页面的 context.pageProps 是同一份引用） */
  readonly pageProps: Record<string, unknown>
}

function toTarget(
  matched: RuntimeRoute,
  location: HostRouterLocation,
  source: NavigationTarget['source'],
): NavigationTarget {
  return {
    name: matched.name,
    path: location.fullPath ?? location.path,
    params: { ...(location.params ?? {}) },
    query: { ...(location.query ?? {}) },
    source,
  }
}

/**
 * 造一个宿主直连渲染面。
 * 典型用法（宿主 main.ts / App.vue）：
 * - vue-router 宿主：`createVueHostRuntimeBinding({ router, app, services })`
 * - 非 vue-router 宿主（如 Framework7）：`createVueHostRuntimeBinding({ routerAdapter, pageRegistry, app, services })`
 */
export function createVueHostSurface(options: VueHostSurfaceOptions): VueHostSurface {
  const adapter: HostRouterAdapter = options.routerAdapter
    ? options.routerAdapter
    : options.router
      ? createVueRouterAdapter(options.router)
      : (() => {
          throw new Error(
            '[wc-runtime-vue] createVueHostSurface 需要传入 router（vue-router）或 routerAdapter（自定义路由适配器）',
          )
        })()

  const pageRegistry = options.pageRegistry ?? null
  const pageProps = shallowReactive<Record<string, unknown>>({})
  let runtimeApi: HostSurfaceRuntimeApi | null = null
  let activeBridge: RouterBridge | null = null
  let offRegistry: (() => void) | null = null
  /** 上次广播过的 expose key 串（避免同一份能力重复广播） */
  let lastExposedKeys = ''

  /** 当前页的 core tag（由内核维护的导航真相源给出） */
  function currentTag(): string | null {
    return runtimeApi?.navigation.current()?.tag ?? null
  }

  function routeForTag(tag: string): RuntimeRoute | null {
    return (runtimeApi?.routes() ?? []).find((item) => item.tag === tag) ?? null
  }

  function resolveShellMethods(): Record<string, unknown> {
    const raw = typeof options.shellMethods === 'function' ? options.shellMethods() : options.shellMethods
    return raw && typeof raw === 'object' ? raw : {}
  }

  function readExposed(tag: string): Record<string, unknown> | null {
    const shell = resolveShellMethods()
    const hasShell = Object.keys(shell).length > 0
    const route = routeForTag(tag)
    const fromAdapter = adapter.getPageExposed?.(tag, route) ?? null
    const fromRegistry = pageRegistry?.get(tag) ?? null

    if (!fromAdapter && !fromRegistry) {
      return hasShell ? { ...shell } : null
    }
    return {
      ...(hasShell ? shell : {}),
      ...(fromAdapter ?? {}),
      ...(fromRegistry ?? {}),
    }
  }

  function exposedKeys(tag: string): string[] {
    const exposed = readExposed(tag)
    if (!exposed) return []
    return Object.keys(exposed).filter((key) => typeof exposed[key] === 'function')
  }

  /** 页面挂载可能晚于本轮导航 → 挂载后若能力清单变了，请内核补广播一次 */
  function rebroadcastIfChanged(tag: string): void {
    const signature = exposedKeys(tag).join(',')
    if (signature === lastExposedKeys) return
    lastExposedKeys = signature
    runtimeApi?.broadcastExposed(tag)
  }

  function syncPageProps(props: Record<string, unknown>): void {
    if (options.passProps === false) return
    for (const key of Object.keys(pageProps)) {
      if (!(key in props)) delete pageProps[key]
    }
    Object.assign(pageProps, props)
  }

  const surface: VueHostSurface = {
    framework: 'vue',
    pageProps,

    bindRuntime(api) {
      runtimeApi = api
      offRegistry?.()
      offRegistry = pageRegistry
        ? pageRegistry.onChange((tag) => {
            if (tag === currentTag()) rebroadcastIfChanged(tag)
          })
        : null

      const app = options.app
      if (!app) return
      // state 走与 container 同款的「浅响应式镜像」（宿主 store 与 runtime 是两份副本，只能推快照）
      const state = shallowReactive<Record<string, unknown>>({ ...api.servicesRef.state })
      api.servicesRef.subscribe((ref, change) => {
        if (change.kind !== 'state') return
        for (const key of change.keys) state[key] = ref.state[key]
      })
      const context = createRuntimeContext(
        api.servicesRef,
        api.navigation,
        state,
        pageProps,
      )
      // 只注入 runtime context：**不**用 provideRuntimeContext（那会顶掉宿主自己的 $tt / $t）
      app.provide(RUNTIME_CONTEXT_KEY, context)
    },

    validateRoutes(routes: readonly RuntimeRoute[]): void {
      // 只在 init 时**报出**（不抛错）：真实项目的页面路由常是登录后 / 按权限才注册的
      // （vben 的 access routes 就是这样），init 时它们不存在很正常。
      // 真正不可渲染时由 canRender 在导航处给出结构化失败。
      const missing = routes
        .filter((route) => !adapter.hasRoute(route))
        .map((route) => `${route.name}(${route.path})`)
      if (!missing.length) return
      console.warn(
        `[wc-runtime-vue] 宿主 router 目前未注册这些页面：${missing.join('、')}。` +
          '常见原因：尚未登录 / 当前账号无权限 / manifest 的 name 与 path 均未匹配到宿主路由。' +
          'agent 导航到它们时会拿到结构化失败，不会静默 404。',
      )
    },

    canRender(route: RuntimeRoute): string | null {
      if (adapter.hasRoute(route)) return null
      return (
        `宿主 router 未注册路由「${route.name}」（path=${route.path}，页面 ${route.tag}）：` +
        '可能尚未登录 / 当前账号无权限 / manifest 的 name 与 path 均未匹配到宿主路由'
      )
    },

    async apply(view: RuntimeView): Promise<void> {
      // 出向路由推进由 createRouterBridge(...).apply 完成；
      // 这里只处理「真实 router 承载不了的东西」：直传 props 的响应式旁路。
      syncPageProps(view.props)
    },

    getPageExposed(tag) {
      const target = tag ?? currentTag()
      if (!target) return null
      return readExposed(target)
    },

    snapshot() {
      const current = adapter.getCurrent()
      if (!current) return null
      const routes = runtimeApi?.routes() ?? []
      const matched = matchCatalogRoute(routes, current)
      // 当前路由不在页面目录内（如登录页 / 404 页）→ 不纳入内核
      if (!matched) return null
      return toTarget(matched, current, 'initial')
    },

    ...(adapter.history ? { history: adapter.history } : {}),

    createRouterBridge(api) {
      activeBridge?.dispose()
      let applying = 0

      const unsubscribe = adapter.subscribe({
        onBefore: (to) => {
          // core 推过来的导航：core 已判定过，直接放行
          if (applying > 0) return true
          const matched = matchCatalogRoute(api.routes, to)
          // 宿主自己的、目录外的路由（登录 / 404 / 演示页）：不归内核管 —— 放行
          if (!matched) return true
          const checked = api.canNavigate(toTarget(matched, to, 'host'))
          return checked.ok ? true : false
        },
        onAfter: (to) => {
          const matched = matchCatalogRoute(api.routes, to)
          if (matched) {
            void nextTick(() => rebroadcastIfChanged(matched.tag))
          }
          if (applying > 0) return // ★ 防回环：这一跳是 core 推过来的，不要再 commit 回去
          if (!matched) return
          void api.commit(toTarget(matched, to, 'host'))
        },
      })

      activeBridge = {
        apply(location, replace) {
          applying += 1
          return Promise.resolve(adapter.navigate(location, replace))
            .catch(() => undefined)
            .finally(() => {
              applying -= 1
            })
        },
        setRoutes() {
          // 宿主路由表是真相：绝不 addRoute
        },
        dispose() {
          unsubscribe()
        },
      }
      return activeBridge
    },

    dispose() {
      activeBridge?.dispose()
      activeBridge = null
      offRegistry?.()
      offRegistry = null
      runtimeApi = null
      lastExposedKeys = ''
    },
  }

  return surface
}
