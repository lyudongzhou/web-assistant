// 标准浏览器内 MCP 契约与客户端按页切片能力类型（零运行时依赖）。
import type {
  MANIFEST_VERSION,
  ManifestEvent,
  ManifestParam,
  ManifestPolicy,
  ManifestProp,
  ManifestRule,
  ManifestShell,
} from './manifest.js'
import type { PageObservation } from './observation.js'

// ---------------------------------------------------------------- 标准 MCP 基础类型

export interface McpToolAnnotations {
  title?: string
  readOnlyHint?: boolean
  destructiveHint?: boolean
  idempotentHint?: boolean
  openWorldHint?: boolean
}

export interface McpTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: McpToolAnnotations
}

export type McpContentBlock = {
  type: 'text'
  text: string
}

export interface McpCallResult {
  content: McpContentBlock[]
  structuredContent?: unknown
  isError?: boolean
}

export interface McpResource {
  uri: string
  name: string
  description?: string
  mimeType?: string
}

export interface McpResourceContent {
  uri: string
  mimeType?: string
  text: string
}

export interface JsonRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

export interface JsonRpcError {
  code: number
  message: string
  data?: unknown
}

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: string | number | null; result: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; error: JsonRpcError }

export interface McpNotification {
  jsonrpc: '2.0'
  method: 'notifications/tools/list_changed' | 'notifications/resources/updated'
  params?: Record<string, unknown>
}

// ---------------------------------------------------------------- 浏览器能力索引与按页切片

/** 精简页面索引（常驻前缀，不含长规则正文与方法完整参数） */
export interface ManifestPageIndex {
  tag: string
  name: string
  path: string
  title?: string
  description?: string
  keywords?: string[]
  exampleQueries?: string[]
  params?: ManifestParam[]
  props?: ManifestProp[]
  events?: string[]
  exposeNames?: string[]
  hasRules?: boolean
  dataSourceCount?: number
}

/** 浏览器在握手时提供给 agent-server 的精简能力索引 */
export interface ManifestIndex {
  version: typeof MANIFEST_VERSION
  shell?: ManifestShell
  /** 方法执行策略字典（自定义 + 实际用到的内置策略） */
  policies?: Record<string, ManifestPolicy>
  rules?: ManifestRule[]
  pages: ManifestPageIndex[]
  /** 可选：原始 manifest 切片目录标识（透传以便验签逐字节一致） */
  chunkDir?: string
  /** 可选：容器映射（透传以便验签逐字节一致） */
  containers?: Record<string, { bundle?: string; tagName?: string }>
  /** 可选：共享样式（透传以便验签逐字节一致） */
  styles?: { shared?: string[] }
  /** 可选 Ed25519 构建期签名信封（ed25519:<kid>:<base64>） */
  _sig?: string
}

/** 单页详细上下文切片（按需懒加载 / recall_page_context 返回） */
export interface PageContextSlice {
  found: boolean
  tag: string
  title?: string
  path?: string
  description?: string
  exposes?: Array<{
    name: string
    signature?: string
    description?: string
    inputSchema?: Record<string, unknown>
    paramNames?: string[]
    policies?: string[]
  }>
  rules?: Array<{ name: string; instructions: string }>
  emits?: ManifestEvent[]
  dataSources?: Array<{
    match: string
    description?: string
    fields?: string[]
    primaryKey?: string
  }>
  error?: string
  /** 可选：绑定所属 manifest.json 的 sha256 摘要，防止跨站混拼切片 */
  manifestHash?: string
  /** 可选 Ed25519 构建期签名信封（ed25519:<kid>:<base64>） */
  _sig?: string
}

/** 每轮随 chat.send 带给 agent-server 的当前页动态快照 */
export interface CurrentPageSnapshot {
  tag: string
  title?: string
  path?: string
  params?: Record<string, unknown>
  query?: Record<string, string | string[]>
  exposedKeys: string[]
  pageContext?: PageContextSlice
  recentObservations?: PageObservation[]
}
