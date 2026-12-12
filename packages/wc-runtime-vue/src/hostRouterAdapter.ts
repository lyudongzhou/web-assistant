// 宿主路由适配器（HostRouterAdapter）与页面能力注册表（PageExposeRegistry）。
//
// 设计目标：
// 1. vue-router（v4 / v5）开箱即用：通过 createVueRouterAdapter(router) 封装，
//    同时支持「按 name 匹配」与「无 name 路由按 path 兜底匹配」（零侵入老项目路由表）。
// 2. 非 vue-router（Framework7 移动端、自定义 Tab 路由、微前端子路由等）可无缝接入：
//    宿主实现 4 个极简方法（getCurrent / hasRoute / navigate / subscribe）即可，
//    并配合 createPageExposeRegistry() 在页面 onMounted 时登记能力（替代 vue-router 独有的 matched.instances）。
import type { Router, RouteLocationNormalized, RouteLocationNormalizedLoaded } from 'vue-router'
import type {
  RuntimeHistory,
  RuntimeLocation,
  RuntimeRoute,
} from '@webassistant/wc-runtime-core'

/** 宿主路由位置的框架无关表示 */
export interface HostRouterLocation {
  name?: string | null
  path: string
  fullPath?: string
  /** 匹配到的路由模板路径列表（如 ['/users/:id']，供动态参数路由反查 manifest） */
  matchedPaths?: readonly string[]
  params?: Record<string, unknown>
  query?: Record<string, string | string[]>
}

/**
 * 宿主直连模式（用法 B）的路由适配契约。
 * 只要实现这 4 个方法，任意路由库（vue-router v4/v5、Framework7、自定义 Tab 等）都能接入。
 */
export interface HostRouterAdapter {
  /** 读取当前激活路由；未就绪或无路由时返回 null */
  getCurrent(): HostRouterLocation | null
  /** 校验目标页面路由是否已在宿主中注册 */
  hasRoute(route: RuntimeRoute): boolean
  /** 推进宿主路由（若已在目标位置应幂等跳过，避免多余历史条目） */
  navigate(location: RuntimeLocation, replace: boolean): void | Promise<void>
  /**
   * 监听宿主自身发起的导航变化（防回环由 hostSurface 统一处理，adapter 只需透传事件）：
   * - onBefore（可选）：若宿主路由支持前置守卫，返回 false 可中止导航
   * - onAfter：导航完成后回调
   */
  subscribe(handlers: {
    onBefore?: (to: HostRouterLocation) => boolean | void | Promise<boolean | void>
    onAfter: (to: HostRouterLocation) => void
  }): () => void
  /** 可选：读取当前激活页面的暴露方法表（vue-router 自动从 matched.instances 读取） */
  getPageExposed?: (tag: string, route: RuntimeRoute | null) => Record<string, unknown> | null
  /** 可选：宿主真实历史（前进 / 后退） */
  history?: RuntimeHistory
}

/**
 * 页面暴露方法注册表（供 Framework7 / 无 vue-router / 手动注册场景使用）。
 * 在页面 onMounted 时 register(tag, methods)，onUnmounted 时调用返回的注销函数即可。
 */
export interface PageExposeRegistry {
  register(tag: string, methods: Record<string, unknown>): () => void
  get(tag: string): Record<string, unknown> | null
  onChange(listener: (tag: string) => void): () => void
  clear(): void
}

export function createPageExposeRegistry(): PageExposeRegistry {
  const entries = new Map<string, Record<string, unknown>>()
  const listeners = new Set<(tag: string) => void>()

  const notify = (tag: string): void => {
    for (const listener of listeners) listener(tag)
  }

  return {
    register(tag, methods) {
      entries.set(tag, methods)
      notify(tag)
      return () => {
        if (entries.get(tag) === methods) {
          entries.delete(tag)
          notify(tag)
        }
      }
    },
    get(tag) {
      return entries.get(tag) ?? null
    },
    onChange(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    clear() {
      const tags = [...entries.keys()]
      entries.clear()
      for (const tag of tags) notify(tag)
    },
  }
}

/** 归一化路径：去掉 query/hash 与尾斜杠（根路径 '/' 保留），补齐前导 '/' */
export function normalizeRoutePath(raw: string): string {
  const withoutSearch = raw.split(/[?#]/, 1)[0] ?? ''
  if (!withoutSearch) return '/'
  const withLead = withoutSearch.startsWith('/') ? withoutSearch : `/${withoutSearch}`
  if (withLead.length > 1 && withLead.endsWith('/')) {
    return withLead.replace(/\/+$/, '') || '/'
  }
  return withLead
}

/** 把模板路径里的 `:param` 段替换成实际参数值（无 name 路由按 path 跳转时使用） */
export function interpolateRoutePath(
  template: string,
  params?: Record<string, unknown>,
): string {
  const normalized = normalizeRoutePath(template)
  if (!params) return normalized
  return normalized.replace(/:([A-Za-z0-9_]+)(\([^)]*\))?[?*+]?/g, (match, key: string) => {
    const value = params[key]
    if (value == null) return match
    return encodeURIComponent(String(value))
  })
}

/**
 * 在页面目录中查找与宿主路由位置匹配的 RuntimeRoute：
 * 1) 优先按 route.name 精确匹配；
 * 2) 无 name 或 name 未命中时，按 matchedPaths（支持动态参数模板如 /users/:id）反查；
 * 3) 最后按归一化 path 精确匹配。
 */
export function matchCatalogRoute(
  routes: readonly RuntimeRoute[],
  location: HostRouterLocation | null | undefined,
): RuntimeRoute | null {
  if (!location) return null
  const name = location.name == null ? '' : String(location.name)
  if (name) {
    const byName = routes.find((route) => route.name === name)
    if (byName) return byName
  }
  if (location.matchedPaths?.length) {
    for (let i = location.matchedPaths.length - 1; i >= 0; i -= 1) {
      const normalized = normalizeRoutePath(location.matchedPaths[i])
      const byMatched = routes.find((route) => normalizeRoutePath(route.path) === normalized)
      if (byMatched) return byMatched
    }
  }
  const targetPath = normalizeRoutePath(location.path)
  return routes.find((route) => normalizeRoutePath(route.path) === targetPath) ?? null
}

/** 同参数判定（用于「已是当前路由 → 不重复导航」） */
function sameParams(
  current: Record<string, unknown> | undefined,
  next: Record<string, unknown> | undefined,
): boolean {
  const a = current ?? {}
  const b = next ?? {}
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (String(a[key] ?? '') !== String(b[key] ?? '')) return false
  }
  return true
}

function sameQuery(
  current: Record<string, unknown> | undefined,
  next: Record<string, unknown> | undefined,
): boolean {
  const a = current ?? {}
  const b = next ?? {}
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (JSON.stringify(a[key] ?? '') !== JSON.stringify(b[key] ?? '')) return false
  }
  return true
}

/** vue-router 写在 `history.state` 里的自有字段（createWebHistory / createWebHashHistory 都会写） */
interface VueRouterHistoryState {
  position?: number
  back?: string | null
  forward?: string | null
}

function readHistoryState(): VueRouterHistoryState | null {
  if (typeof window === 'undefined') return null
  const state = window.history?.state as VueRouterHistoryState | null | undefined
  return state ?? null
}

function toHostLocation(
  loaded: RouteLocationNormalized | RouteLocationNormalizedLoaded,
): HostRouterLocation {
  return {
    name: loaded.name == null ? null : String(loaded.name),
    path: loaded.path,
    fullPath: loaded.fullPath,
    matchedPaths: loaded.matched.map((record) => record.path),
    params: { ...loaded.params } as Record<string, unknown>,
    query: { ...loaded.query } as Record<string, string | string[]>,
  }
}

/**
 * 将 vue-router（v4 / v5）包装为标准 HostRouterAdapter：
 * - 优先按 route.name 校验与跳转；
 * - 若宿主路由未配置 name，自动按归一化 path 兜底校验与跳转（零侵入老项目路由表）。
 */
export function createVueRouterAdapter(router: Router): HostRouterAdapter {
  function hasPathRoute(path: string): boolean {
    const normalized = normalizeRoutePath(path)
    return router.getRoutes().some((record) => normalizeRoutePath(record.path) === normalized)
  }

  return {
    getCurrent() {
      const loaded = router.currentRoute.value
      if (!loaded) return null
      return toHostLocation(loaded)
    },

    hasRoute(route) {
      if (router.hasRoute(route.name)) return true
      return hasPathRoute(route.path)
    },

    navigate(location, replace) {
      const current = router.currentRoute.value
      const hasNamed = router.hasRoute(location.name)
      const resolvedPath = interpolateRoutePath(location.path, location.params)

      if (current) {
        const sameByName =
          hasNamed && current.name != null && String(current.name) === location.name
        const sameByPath =
          !hasNamed && normalizeRoutePath(current.path) === normalizeRoutePath(resolvedPath)
        if (
          (sameByName || sameByPath) &&
          sameParams(current.params as Record<string, unknown>, location.params) &&
          sameQuery(current.query as Record<string, unknown>, location.query)
        ) {
          return
        }
      }

      const target = hasNamed
        ? {
            name: location.name,
            params: location.params as never,
            query: location.query as never,
          }
        : {
            path: resolvedPath,
            query: location.query as never,
          }

      const task = replace ? router.replace(target) : router.push(target)
      return task.catch(() => undefined).then(() => undefined)
    },

    subscribe({ onBefore, onAfter }) {
      const offBefore = onBefore
        ? router.beforeEach((to) => {
            const verdict = onBefore(toHostLocation(to))
            if (verdict && typeof (verdict as Promise<unknown>).then === 'function') {
              return (verdict as Promise<boolean | void>).then((res) => (res === false ? false : true))
            }
            return verdict === false ? false : true
          })
        : () => undefined

      const offAfter = router.afterEach((to, _from, failure) => {
        if (failure) return
        onAfter(toHostLocation(to))
      })

      return () => {
        offBefore()
        offAfter()
      }
    },

    getPageExposed(_tag, route) {
      const loaded = router.currentRoute.value as
        | (RouteLocationNormalizedLoaded & { matched: Array<{ path: string; instances?: Record<string, unknown> }> })
        | undefined
      if (!loaded) return null
      if (route) {
        const nameMatch = loaded.name != null && String(loaded.name) === route.name
        const pathMatch =
          normalizeRoutePath(loaded.path) === normalizeRoutePath(route.path) ||
          loaded.matched.some(
            (record) => normalizeRoutePath(record.path) === normalizeRoutePath(route.path),
          )
        if (!nameMatch && !pathMatch) return null
      }
      // 从最深一层 matched 往上找第一个挂载了组件实例的记录（页面内嵌套路由时取最内层）
      for (const record of [...loaded.matched].reverse()) {
        const instance = record.instances?.default as
          | {
              exposed?: Record<string, unknown> | null
              $?: { exposed?: Record<string, unknown> | null }
            }
          | null
          | undefined
        const exposed = instance?.exposed ?? instance?.$?.exposed ?? null
        if (exposed && typeof exposed === 'object') return exposed
      }
      return null
    },

    history: {
      // 真实 URL 是最终裁决：vue-router 把 position / back / forward 写进 history.state
      get canGoBack() {
        const state = readHistoryState()
        if (!state) return false
        if (typeof state.position === 'number') return state.position > 0
        return state.back != null
      },
      get canGoForward() {
        return Boolean(readHistoryState()?.forward)
      },
      go(delta) {
        router.go(delta)
      },
    },
  }
}
