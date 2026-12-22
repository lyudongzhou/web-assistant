// W3C WebMCP（document.modelContext）渐进增强适配器：
// - 自动特性检测；不支持 / 非 HTTPS / 未开启实验特性时静默返回空卸载函数，绝不报错。
// - 监听 mcp 的 notifications/tools/list_changed，用 AbortController 对每个工具做增量 reconcile
//   （切页时 abort 旧页工具，异步 registerTool 注册新页工具）。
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

export interface WebMcpAdapterOptions {
  /** 自定义 document / modelContext 供单测注入 */
  modelContext?: ModelContextLike | null
}

function detectModelContext(override?: ModelContextLike | null): ModelContextLike | null {
  if (override !== undefined) return override
  if (typeof document === 'undefined') return null
  const candidate = (document as unknown as { modelContext?: ModelContextLike }).modelContext
  if (candidate && typeof candidate.registerTool === 'function') return candidate
  return null
}

export function attachWebMcpAdapter(
  mcp: Pick<BrowserMcpAbility, 'listTools' | 'callTool' | 'subscribe'>,
  options: WebMcpAdapterOptions = {},
): () => void {
  const detected = detectModelContext(options.modelContext)
  if (!detected) {
    return () => undefined
  }
  const modelContext = detected

  const registered = new Map<string, { signature: string; controller: AbortController }>()
  let chain: Promise<void> = Promise.resolve()
  let detached = false

  function signatureOf(tool: McpTool): string {
    return JSON.stringify({
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations ?? null,
    })
  }

  function reconcile(): void {
    chain = chain
      .then(async () => {
        if (detached) return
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
            await modelContext.registerTool(
              {
                name: tool.name,
                description: tool.description,
                inputSchema: tool.inputSchema,
                ...(tool.annotations ? { annotations: { ...tool.annotations } } : {}),
                execute: (input) => mcp.callTool(tool.name, input),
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
      })
      .catch(() => undefined)
  }

  const unsub = mcp.subscribe((notification) => {
    if (notification.method === 'notifications/tools/list_changed') {
      reconcile()
    }
  })

  reconcile()

  return () => {
    if (detached) return
    detached = true
    unsub()
    for (const entry of registered.values()) {
      entry.controller.abort()
    }
    registered.clear()
  }
}
