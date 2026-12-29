// 浏览器内标准 MCP Server 核心（mcp ability）：
// 统一向 agent-server（JSON-RPC / RPC）、W3C WebMCP（document.modelContext）与
// Chrome 插件 / Browser Tool（同源 postMessage 桥）暴露工具、资源与变更通知。
import type {
  ChatUserRule,
  CurrentPageSnapshot,
  JsonRpcRequest,
  JsonRpcResponse,
  ManifestIndex,
  McpCallResult,
  McpNotification,
  McpResource,
  McpResourceContent,
  McpTool,
  PageContextSlice,
} from '@webassistant/protocol'
import type { Runtime } from '@webassistant/wc-runtime-core'
import { createManifestStore } from './manifestStore.js'
import { createObservationBuffer } from './observationBuffer.js'
import { createToolExecutor, type RawToolResult, type ToolProjection } from './toolExecutor.js'
import { attachWebMcpAdapter, type WebMcpAdapterOptions } from './webMcpAdapter.js'
import { attachWindowBridge, type WindowBridgeOptions } from './windowBridge.js'
import { createWsBridge, type WsBridgeController, type WsBridgeOptions } from './wsBridge.js'

export interface BrowserMcpOptions {
  /** 大站点按页懒加载切片回调（可选；优先级高于 chunkBaseUrl 自动拉取） */
  loadPageChunk?: (tag: string) => Promise<PageContextSlice | null>
  /**
   * manifest 所在基础路径（如 `'/wc'`）。
   * 当 `runtime.manifest.chunkDir` 存在且未传自定义 `loadPageChunk` 时，
   * 自动按 `${chunkBaseUrl}/${chunkDir}/${tag}.json` 按需拉取页面切片。
   */
  chunkBaseUrl?: string
  /** 自定义 fetch 实现（供单测或非浏览器环境注入，默认 globalThis.fetch） */
  fetchImpl?: typeof fetch
  /** 读取浏览器 localStorage 中已启用的个人规则（供 webmcp://user-rules 资源读取） */
  getUserRules?: () => ChatUserRule[]
  /** 渲染后等待异步组件暴露方法的最长时间（ms，缺省 500） */
  hydrationTimeoutMs?: number
  /** 本地观察缓冲上限（缺省 40） */
  maxObservations?: number
  /** wait_for_observation 默认超时（ms，缺省 8000） */
  observationTimeoutMs?: number
}

export interface BrowserMcpAbility {
  listTools(projection?: ToolProjection): McpTool[]
  callTool(name: string, args?: Record<string, unknown>): Promise<McpCallResult>
  /** 内部/chat-client 专用的原始结构化结果（保留 ActivityAckData 形状供 tool.result 使用） */
  callToolRaw(name: string, args?: Record<string, unknown>): Promise<RawToolResult>
  listResources(): McpResource[]
  readResource(uri: string): Promise<McpResourceContent>
  handleJsonRpc(request: JsonRpcRequest): Promise<JsonRpcResponse>
  getManifestIndex(): ManifestIndex
  getCurrentPageSnapshot(): CurrentPageSnapshot | null
  subscribe(listener: (notification: McpNotification) => void): () => void
  attachWebMcp(options?: WebMcpAdapterOptions): () => void
  attachWindowBridge(options?: WindowBridgeOptions): () => void
  createWsBridge(options?: WsBridgeOptions): WsBridgeController
  dispose(): void
}

const MCP_PROTOCOL_VERSION = '2025-03-26'

const BASE_RESOURCES: McpResource[] = [
  {
    uri: 'webmcp://manifest',
    name: 'Site Manifest Index',
    description: '站点精简能力索引（全局规则、Shell 方法与页面目录）',
    mimeType: 'application/json',
  },
  {
    uri: 'webmcp://page/current',
    name: 'Current Page Context',
    description: '当前激活路由的动态快照、方法列表、页面规则与最近观察',
    mimeType: 'application/json',
  },
  {
    uri: 'webmcp://observations/recent',
    name: 'Recent Observations',
    description: '浏览器本地最近去重后的 apiBus 数据上报与页面事件',
    mimeType: 'application/json',
  },
  {
    uri: 'webmcp://user-rules',
    name: 'User Local Rules',
    description: '用户在当前浏览器启用的个人规则/偏好',
    mimeType: 'application/json',
  },
]

function jsonRpcOk(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

function jsonRpcErr(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  }
}

export function createBrowserMcp(
  runtime: Pick<Runtime, 'manifest' | 'routes' | 'current' | 'navigate' | 'getPageExposed' | 'on'>,
  options: BrowserMcpOptions = {},
): BrowserMcpAbility {
  const autoLoadPageChunk: BrowserMcpOptions['loadPageChunk'] = options.loadPageChunk
    ? options.loadPageChunk
    : options.chunkBaseUrl
      ? async (tag: string): Promise<PageContextSlice | null> => {
          const chunkDir = runtime.manifest?.chunkDir
          if (!chunkDir) return null
          const fetcher = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined)
          if (!fetcher) return null
          const base = options.chunkBaseUrl!.replace(/\/+$/, '')
          const dir = chunkDir.replace(/^\/+|\/+$/g, '')
          const url = `${base}/${dir}/${encodeURIComponent(tag)}.json`
          try {
            const res = await fetcher(url)
            if (!res.ok) return null
            const data = (await res.json()) as PageContextSlice
            return data && typeof data === 'object' ? data : null
          } catch {
            return null
          }
        }
      : undefined

  const manifestStore = createManifestStore({
    getManifest: () => runtime.manifest,
    loadPageChunk: autoLoadPageChunk,
  })
  const observationBuffer = createObservationBuffer(runtime, {
    maxItems: options.maxObservations,
  })
  const exposedByTag = new Map<string, string[]>()
  const toolExecutor = createToolExecutor(runtime, manifestStore, observationBuffer, {
    hydrationTimeoutMs: options.hydrationTimeoutMs,
    observationTimeoutMs: options.observationTimeoutMs,
    getExposedKeys: (tag) => exposedByTag.get(tag) ?? [],
  })

  const listeners = new Set<(notification: McpNotification) => void>()
  const cleanups: Array<() => void> = []
  let disposed = false

  function emit(notification: McpNotification): void {
    if (disposed) return
    for (const listener of listeners) listener(notification)
  }

  function prefetchPageSlice(tag: string | undefined): void {
    if (!tag || !autoLoadPageChunk || !runtime.manifest?.chunkDir) return
    void manifestStore.getPageContext(tag).then(() => {
      if (disposed) return
      emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
      emit({
        jsonrpc: '2.0',
        method: 'notifications/resources/updated',
        params: { uri: 'webmcp://page/current' },
      })
    })
  }

  // 若创建时已落在某个路由（如 host adopt），后台预热当前页切片
  prefetchPageSlice(runtime.current?.route.tag)

  cleanups.push(
    runtime.on('navigate', ({ route }) => {
      prefetchPageSlice(route.tag)
      emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
      emit({
        jsonrpc: '2.0',
        method: 'notifications/resources/updated',
        params: { uri: 'webmcp://page/current' },
      })
    }),
  )
  cleanups.push(
    runtime.on('page-exposed-changed', (info) => {
      exposedByTag.set(info.tag, [...info.keys])
      emit({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
      emit({
        jsonrpc: '2.0',
        method: 'notifications/resources/updated',
        params: { uri: 'webmcp://page/current' },
      })
    }),
  )
  cleanups.push(
    runtime.on('page-data', () => {
      emit({
        jsonrpc: '2.0',
        method: 'notifications/resources/updated',
        params: { uri: 'webmcp://observations/recent' },
      })
    }),
  )
  cleanups.push(
    runtime.on('page-event', () => {
      emit({
        jsonrpc: '2.0',
        method: 'notifications/resources/updated',
        params: { uri: 'webmcp://observations/recent' },
      })
    }),
  )

  function getCurrentPageSnapshot(): CurrentPageSnapshot | null {
    const active = runtime.current
    if (!active) return null
    const tag = active.route.tag
    const live = runtime.getPageExposed(tag)
    const liveKeys = live
      ? Object.keys(live).filter((k) => typeof live[k] === 'function')
      : []
    const exposedKeys = liveKeys.length ? liveKeys : (exposedByTag.get(tag) ?? [])
    const slice = manifestStore.getPageContextSync(tag)
    const recentObservations = observationBuffer.getCompactRecent(20)
    return {
      tag,
      ...(active.route.title ? { title: active.route.title } : {}),
      path: active.location.path,
      params: active.location.params,
      query: active.location.query,
      exposedKeys,
      ...(slice.found ? { pageContext: slice } : {}),
      ...(recentObservations.length ? { recentObservations } : {}),
    }
  }

  function listResources(): McpResource[] {
    const pageResources: McpResource[] = manifestStore.getManifestIndex().pages.map((p) => ({
      uri: `webmcp://page/${p.tag}`,
      name: p.title || p.name || p.tag,
      description: p.description || `页面 <${p.tag}> 的详细上下文与规则`,
      mimeType: 'application/json',
    }))
    return [...BASE_RESOURCES, ...pageResources]
  }

  async function readResource(uri: string): Promise<McpResourceContent> {
    if (uri === 'webmcp://manifest') {
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(manifestStore.getManifestIndex()),
      }
    }
    if (uri === 'webmcp://page/current') {
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(getCurrentPageSnapshot()),
      }
    }
    if (uri === 'webmcp://observations/recent') {
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(observationBuffer.getCompactRecent(20)),
      }
    }
    if (uri === 'webmcp://user-rules') {
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(options.getUserRules?.() ?? []),
      }
    }
    if (uri.startsWith('webmcp://page/')) {
      const tag = decodeURIComponent(uri.slice('webmcp://page/'.length))
      const slice = await manifestStore.getPageContext(tag)
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(slice),
      }
    }
    throw new Error(`未知的资源 URI：${uri}`)
  }

  async function handleJsonRpc(request: JsonRpcRequest): Promise<JsonRpcResponse> {
    const id = request.id ?? null
    if (!request || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      return jsonRpcErr(id, -32600, 'Invalid JSON-RPC Request')
    }
    const params = request.params ?? {}

    try {
      switch (request.method) {
        case 'initialize':
          return jsonRpcOk(id, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: true },
              resources: { subscribe: true, listChanged: true },
            },
            serverInfo: {
              name: '@webassistant/mcp-browser',
              version: '0.1.0',
            },
          })

        case 'ping':
          return jsonRpcOk(id, {})

        case 'tools/list': {
          const projection = params.projection === 'meta' ? 'meta' : 'direct'
          return jsonRpcOk(id, { tools: toolExecutor.listTools(projection) })
        }

        case 'tools/call': {
          const name = typeof params.name === 'string' ? params.name : ''
          if (!name) return jsonRpcErr(id, -32602, 'tools/call requires params.name')
          const args =
            params.arguments && typeof params.arguments === 'object'
              ? (params.arguments as Record<string, unknown>)
              : {}
          const result = await toolExecutor.callTool(name, args)
          return jsonRpcOk(id, result)
        }

        case 'resources/list':
          return jsonRpcOk(id, { resources: listResources() })

        case 'resources/read': {
          const uri = typeof params.uri === 'string' ? params.uri : ''
          if (!uri) return jsonRpcErr(id, -32602, 'resources/read requires params.uri')
          const content = await readResource(uri)
          return jsonRpcOk(id, { contents: [content] })
        }

        default:
          return jsonRpcErr(id, -32601, `Method not found: ${request.method}`)
      }
    } catch (cause) {
      return jsonRpcErr(id, -32603, cause instanceof Error ? cause.message : String(cause))
    }
  }

  const ability: BrowserMcpAbility = {
    listTools: (projection) => toolExecutor.listTools(projection),
    callTool: (name, args) => toolExecutor.callTool(name, args),
    callToolRaw: (name, args) => toolExecutor.callToolRaw(name, args),
    listResources,
    readResource,
    handleJsonRpc,
    getManifestIndex: () => manifestStore.getManifestIndex(),
    getCurrentPageSnapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    attachWebMcp: (adapterOpts) => attachWebMcpAdapter(ability, adapterOpts),
    attachWindowBridge: (bridgeOpts) => attachWindowBridge(ability, bridgeOpts),
    createWsBridge: (wsOpts) => createWsBridge(ability, wsOpts),
    dispose() {
      if (disposed) return
      disposed = true
      for (const cleanup of cleanups) cleanup()
      cleanups.length = 0
      listeners.clear()
      toolExecutor.dispose()
      observationBuffer.dispose()
      manifestStore.clearCache()
    },
  }

  return ability
}
