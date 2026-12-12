// 宿主直连 runtime（用法 B 的门面）—— 宿主项目用这一个函数即可把 agent 接到自己的真实路由上。
//
// 典型用法（宿主 main.ts / App.vue）：
// ```ts
// import { createVueHostRuntimeBinding } from '@webassistant/wc-runtime-vue/host-router'
//
// // 推荐：一次给 router/app/services，拿回可直接摊给 useWebAssistant 的注入口
// const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })
// useWebAssistant({ createRuntime, services })
//
// // 或者直接用底层函数（需要自定义时）：
// const makeRuntime = ({ base, initial }) => createVueHostRuntime({
//   router,
//   app,
//   manifestUrl: `${base}/manifest.json`,   // ← 这个映射容易写错，binding 已封装
//   initial,
// })
// ```
// 语义要点：
//   - 页面在宿主自己的 <router-view> 渲染，不进容器、不编译 WC
//   - 页面目录（manifest）的 name 必须等于宿主 route 的 name（init 时校验，缺失一次性报错）
//   - 首屏默认 adopt 宿主当前路由（`adopt: false` 可关），因此不需要 initialPage
//   - **agent 能看到什么全由宿主决定**：runtime 不自动采集任何请求；
//     宿主在需要的地方 `apiBus.report({ source, data })` 显式上报一次即可（不调 = 零数据出网）
//   - 只在一个位置挂载（apiBus 是全局单例）
//   - manifest 与容器模式（用法 A）**共用同一份**：其中的 `containers` / `pages[].bundle`
//     由宿主渲染面归一化为空（见 wc-runtime-core 的 `forHostSurface`），不会去加载 bundle
import { createRuntime, type CreateRuntimeOptions, type Runtime } from '@webassistant/wc-runtime-core'
import type { App } from 'vue'
import type { Router } from 'vue-router'
import { createVueHostSurface } from './hostSurface.js'
import {
  createVueRouterAdapter,
  createPageExposeRegistry,
  matchCatalogRoute,
  normalizeRoutePath,
  interpolateRoutePath,
  type HostRouterAdapter,
  type HostRouterLocation,
  type PageExposeRegistry,
} from './hostRouterAdapter.js'
import {
  DEFAULT_MANIFEST_BASE,
  resolveHostManifestUrl,
  type HostRuntimeContextLike,
} from './hostManifestUrl.js'

export {
  resolveHostManifestUrl,
  DEFAULT_MANIFEST_BASE,
  type HostRuntimeContextLike,
  createVueRouterAdapter,
  createPageExposeRegistry,
  matchCatalogRoute,
  normalizeRoutePath,
  interpolateRoutePath,
  type HostRouterAdapter,
  type HostRouterLocation,
  type PageExposeRegistry,
}

export interface CreateVueHostRuntimeOptions
  extends Omit<CreateRuntimeOptions, 'surface' | 'hostSurface' | 'adapters'> {
  /** 宿主真实 vue-router（v4 / v5，web / hash 历史都行）；与 routerAdapter 二选一 */
  router?: Router
  /** 自定义宿主路由适配器（用于 Framework7、无路由 Tab 等非 vue-router 宿主）；与 router 二选一 */
  routerAdapter?: HostRouterAdapter
  /** 可选页面能力注册表（配合非 vue-router 适配器使用） */
  pageRegistry?: PageExposeRegistry
  /** 宿主 app：给了就能把 runtime context provide 给页面（`useRuntimeServices()` 可用） */
  app?: App
  /** 是否把直传 props 走旁路下发（缺省 true） */
  passProps?: boolean
  /**
   * 自定义全局 Shell Ambient MCP 方法表（或 getter）：
   * 任意页面均可直接通过 `call_page_method` 调用，不必在每个业务页面重复 defineExpose。
   */
  shellMethods?: Record<string, unknown> | (() => Record<string, unknown> | null | undefined)
}

/** 当前活跃的 host runtime 数（apiBus 是全局单例 → 不允许并存） */
let activeHostRuntimes = 0

export function createVueHostRuntime(options: CreateVueHostRuntimeOptions): Runtime {
  const { router, routerAdapter, pageRegistry, app, passProps, shellMethods, ...rest } = options

  if (activeHostRuntimes > 0) {
    console.warn(
      '[wc-runtime-vue] 检测到第二个 host 模式 runtime：数据上报通道（apiBus）是全局单例，' +
        '多实例会互相抢占。请只在布局外壳里挂载一处 <WebAssistant>（不要挂在路由组件内）。',
    )
  }
  activeHostRuntimes += 1

  const runtime = createRuntime({
    ...rest,
    surface: 'host',
    hostSurface: createVueHostSurface({
      router,
      routerAdapter,
      pageRegistry,
      app,
      passProps,
      shellMethods,
    }),
    // 首屏语义由内核统一：host 模式不传 initial 时不自动打开任何页面（页面由宿主 URL 决定），
    // 只靠 adopt 把宿主当前路由纳入内核
    adopt: rest.adopt ?? true,
  })

  // 记账：dispose 时把活跃计数还回去（Runtime 是带 getter 的对象，不能简单展开复制）
  const originalDispose = runtime.dispose.bind(runtime)
  let released = false
  Object.defineProperty(runtime, 'dispose', {
    configurable: true,
    writable: true,
    value: () => {
      if (!released) {
        released = true
        activeHostRuntimes = Math.max(0, activeHostRuntimes - 1)
      }
      originalDispose()
    },
  })

  return runtime
}

export interface CreateVueHostRuntimeBindingOptions extends CreateVueHostRuntimeOptions {
  /**
   * manifest 地址。缺省按 chat-client 的上下文基址拼 `{base}/manifest.json`（base 缺省 '/wc'）。
   */
  manifestUrl?: string
}

/**
 * 把「宿主直连 runtime」与 chat-client 的 runtime 注入口**对齐成一个对象**：
 *
 * ```ts
 * const { createRuntime } = createVueHostRuntimeBinding({ router, app, services })
 * const assistant = useWebAssistant({ createRuntime, services })   // surface 缺省即 host
 * ```
 *
 * 收敛掉宿主每次都要手写的两处映射（都是**错了不报错**的那种）：
 *   - `context.base → manifestUrl`（写错只是拿不到页面目录，agent 静默失明）
 *   - `context.initial → initial`（漏了 `initialPage` 就静默失效）
 */
export function createVueHostRuntimeBinding(
  options: CreateVueHostRuntimeBindingOptions,
): { createRuntime: (context?: HostRuntimeContextLike) => Runtime } {
  const { manifestUrl, initial: defaultInitial, ...rest } = options
  return {
    createRuntime: (context?: HostRuntimeContextLike) =>
      createVueHostRuntime({
        ...rest,
        manifestUrl: resolveHostManifestUrl(manifestUrl, context),
        // host 模式：不传 initial 时不自动打开任何页面（页面由宿主 URL 决定），`null` 即此意
        initial: context?.initial ?? defaultInitial ?? null,
      }),
  }
}
