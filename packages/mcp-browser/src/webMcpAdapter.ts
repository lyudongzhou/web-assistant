// W3C WebMCP（document.modelContext / 兼容 navigator.modelContext）渐进增强适配器：
// - 自动特性检测 + 延迟注入轮询（兼容扩展脚本在页面加载之后才注入 modelContext 的场景）；
// - 不支持 / 非 HTTPS / 未开启实验特性时静默降级，绝不报错；
// - 监听 mcp 的 notifications/tools/list_changed，用 AbortController 对每个工具做增量 reconcile
//   （切页时 abort 旧页工具，异步 registerTool 注册新页工具）；
// - 实时上报注册状态与调用活跃态，供 Dock 胶囊与状态面板展示。
import type { McpTool } from '@webassistant/protocol'
import type { BrowserMcpAbility } from './browserMcp.js'

export interface ModelContextLike {
  registerTool(
    tool: {
      name: string
      description: string
      inputSchema: Record<string, unknown>
      annotations?: Record<string, unknown>
      execute: (input: Record<string, unknown>) => Promise<unknown>
    },
    options?: { signal?: AbortSignal },
  ): Promise<void> | void
}

export type WebMcpSource = 'document' | 'navigator' | 'custom' | null

export interface WebMcpAdapterState {
  /** 浏览器或扩展是否已提供 modelContext */
  available: boolean
  /** 检测到的挂载来源 */
  source: WebMcpSource
  /** 当前已成功注册到浏览器的工具数 */
  registeredCount: number
  /** 当前是否有本地 Agent 正在执行工具 */
  busy: boolean
  /** 最近一次本地 Agent 调用工具的时间戳（ms） */
  lastActivityAt: number | null
}

export interface WebMcpAdapterOptions {
  /** 自定义 document / modelContext 供单测注入；传 null 表示显式禁用检测 */
  modelContext?: ModelContextLike | null
  /**
   * 延迟注入检测间隔（ms，缺省 1500；设为 0 关闭轮询）。
   * 某些 WebMCP 扩展在页面脚本之后才注入 document.modelContext，轮询会在首次检测到后自动停止。
   */
  pollIntervalMs?: number
  /** 状态变化回调（可用性 / 已注册工具数 / 调用活跃态） */
  onStateChange?: (state: WebMcpAdapterState) => void
}

function detectModelContext(
  override?: ModelContextLike | null,
): { ctx: ModelContextLike; source: Exclude<WebMcpSource, null> } | null {
  if (override === null) return null
  if (override !== undefined) return { ctx: override, source: 'custom' }
  if (typeof document !== 'undefined') {
    const docCtx = (document as unknown as { modelContext?: ModelContextLike }).modelContext
    if (docCtx && typeof docCtx.registerTool === 'function') {
      return { ctx: docCtx, source: 'document' }
    }
  }
  if (typeof navigator !== 'undefined') {
    const navCtx = (navigator as unknown as { modelContext?: ModelContextLike }).modelContext
    if (navCtx && typeof navCtx.registerTool === 'function') {
      return { ctx: navCtx, source: 'navigator' }
    }
  }
  return null
}

export function attachWebMcpAdapter(
  mcp: Pick<BrowserMcpAbility, 'listTools' | 'callTool' | 'subscribe'>,
  options: WebMcpAdapterOptions = {},
): () => void {
  const registered = new Map<string, { signature: string; controller: AbortController }>()
  let chain: Promise<void> = Promise.resolve()
  let detached = false
  let modelContext: ModelContextLike | null = null
  let source: WebMcpSource = null
  let activeCalls = 0
  let lastActivityAt: number | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let unsub: (() => void) | null = null

  function emitState(): void {
    if (detached) return
    options.onStateChange?.({
      available: modelContext !== null,
      source,
      registeredCount: registered.size,
      busy: activeCalls > 0,
      lastActivityAt,
    })
  }

  function signatureOf(tool: McpTool): string {
    return JSON.stringify({
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations ?? null,
    })
  }

  function reconcile(): void {
    if (!modelContext || detached) return
    const ctx = modelContext
    chain = chain
      .then(async () => {
        if (detached || !ctx) return
        const tools = mcp.listTools('direct')
        const nextNames = new Set(tools.map((t) => t.name))

        // 先卸掉已不存在或签名变更的工具
        for (const [name, entry] of [...registered.entries()]) {
          const next = tools.find((t) => t.name === name)
          if (!next || signatureOf(next) !== entry.signature) {
            entry.controller.abort()
            registered.delete(name)
          }
        }

        // 注册新工具或更新后的工具
        for (const tool of tools) {
          if (detached) break
          if (!nextNames.has(tool.name) || registered.has(tool.name)) continue
          const controller = new AbortController()
          const signature = signatureOf(tool)
          try {
            await ctx.registerTool(
              {
                name: tool.name,
                description: tool.description,
                inputSchema: tool.inputSchema,
                ...(tool.annotations ? { annotations: { ...tool.annotations } } : {}),
                execute: async (input) => {
                  activeCalls += 1
                  lastActivityAt = Date.now()
                  emitState()
                  try {
                    return await mcp.callTool(tool.name, input)
                  } finally {
                    activeCalls = Math.max(0, activeCalls - 1)
                    lastActivityAt = Date.now()
                    emitState()
                  }
                },
              },
              { signal: controller.signal },
            )
            if (detached) {
              controller.abort()
              break
            }
            registered.set(tool.name, { signature, controller })
          } catch {
            // 浏览器可能因重复名 / 权限拒绝个别工具，保持其余工具继续可用
            controller.abort()
          }
        }
        emitState()
      })
      .catch(() => undefined)
  }

  function bindDetected(found: { ctx: ModelContextLike; source: Exclude<WebMcpSource, null> }): void {
    modelContext = found.ctx
    source = found.source
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (!unsub) {
      unsub = mcp.subscribe((notification) => {
        if (notification.method === 'notifications/tools/list_changed') {
          reconcile()
        }
      })
    }
    emitState()
    reconcile()
  }

  const initial = detectModelContext(options.modelContext)
  if (initial) {
    bindDetected(initial)
  } else {
    emitState()
    const pollMs = options.pollIntervalMs ?? 1500
    if (options.modelContext === undefined && pollMs > 0) {
      pollTimer = setInterval(() => {
        if (detached) return
        const found = detectModelContext()
        if (found) bindDetected(found)
      }, pollMs)
    }
  }

  return () => {
    if (detached) return
    detached = true
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    unsub?.()
    unsub = null
    for (const entry of registered.values()) {
      entry.controller.abort()
    }
    registered.clear()
  }
}
