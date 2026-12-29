// 双投影工具执行器：
// - meta 模式（给官方 agent-server，保住 Prefix Prompt Cache）：
//     render / call_page_method / recall_page_context / wait_for_observation / search_pages
// - direct 模式（给 WebMCP / Browser Tool / 外部 User Agent）：
//     navigate_page / search_pages / recall_page_context / wait_for_observation
//     + 全局 shell__<method> + 仅当前激活页 <tag>__<method>
import type {
  ManifestMethod,
  ManifestPolicy,
  McpCallResult,
  McpTool,
  McpToolAnnotations,
  ObservationMatch,
} from '@webassistant/protocol'
import { withActivityOrigin, type Runtime } from '@webassistant/wc-runtime-core'
import { compactSignature, type ManifestStore } from './manifestStore.js'
import type { ObservationBuffer } from './observationBuffer.js'

export type ToolProjection = 'meta' | 'direct'

export type RawToolResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string }

export interface ToolExecutorOptions {
  /** render 后等待目标页异步组件挂载 expose 的最长时间（ms，缺省 500） */
  hydrationTimeoutMs?: number
  /** wait_for_observation 默认上限（ms，缺省 8000） */
  observationTimeoutMs?: number
  /** 获取当前页已广播的 expose keys */
  getExposedKeys?: (tag: string) => string[]
}

export interface ToolExecutor {
  listTools(projection?: ToolProjection): McpTool[]
  callToolRaw(name: string, args?: Record<string, unknown>): Promise<RawToolResult>
  callTool(name: string, args?: Record<string, unknown>): Promise<McpCallResult>
  dispose(): void
}

const DEFAULT_HYDRATION_TIMEOUT_MS = 500
const DEFAULT_OBSERVATION_TIMEOUT_MS = 8_000
const SHELL_PREFIX = 'shell__'

function toMcpResult(raw: RawToolResult): McpCallResult {
  if (!raw.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: raw.error }],
    }
  }
  const text = typeof raw.data === 'string' ? raw.data : safeJson(raw.data)
  return {
    content: [{ type: 'text', text }],
    structuredContent: raw.data,
  }
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? 'null'
  } catch {
    return String(value)
  }
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return Boolean(value) && (typeof value === 'object' || typeof value === 'function') && typeof (value as Promise<unknown>).then === 'function'
}

function sanitizeToolSegment(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_.-]/g, '_')
}

interface ResolvedMethodPolicyInfo {
  annotations: McpToolAnnotations
  requiresUserConfirmation: boolean
  resultHints: string[]
}

function resolveMethodPolicyInfo(
  policyNames: string[] | undefined,
  catalog: Record<string, ManifestPolicy>,
): ResolvedMethodPolicyInfo {
  if (!policyNames?.length) {
    return {
      annotations: { readOnlyHint: false },
      requiresUserConfirmation: false,
      resultHints: [],
    }
  }
  let readOnlyHint: boolean | undefined
  let destructiveHint: boolean | undefined
  let idempotentHint: boolean | undefined
  let requiresUserConfirmation = false
  const resultHints: string[] = []

  for (const name of policyNames) {
    const def = catalog[name]
    if (!def) continue
    if (def.annotations?.destructiveHint) destructiveHint = true
    else if (destructiveHint === undefined && def.annotations?.destructiveHint === false) {
      destructiveHint = false
    }
    if (def.annotations?.readOnlyHint === false) readOnlyHint = false
    else if (readOnlyHint === undefined && def.annotations?.readOnlyHint === true) {
      readOnlyHint = true
    }
    if (def.annotations?.idempotentHint === false) idempotentHint = false
    else if (idempotentHint === undefined && def.annotations?.idempotentHint === true) {
      idempotentHint = true
    }
    if (def.requiresUserConfirmation) requiresUserConfirmation = true
    if (def.resultHint?.trim()) resultHints.push(def.resultHint.trim())
  }

  if (destructiveHint) readOnlyHint = false
  const annotations: McpToolAnnotations = {
    readOnlyHint: readOnlyHint ?? false,
    ...(destructiveHint !== undefined ? { destructiveHint } : {}),
    ...(idempotentHint !== undefined ? { idempotentHint } : {}),
  }
  return { annotations, requiresUserConfirmation, resultHints }
}

function methodToDirectTool(
  prefix: string,
  method: ManifestMethod,
  scopeLabel: string,
  policyCatalog: Record<string, ManifestPolicy>,
): McpTool {
  const sig = method.signature ? compactSignature(method.signature) : undefined
  const inputSchema: Record<string, unknown> = method.inputSchema
    ? method.inputSchema
    : {
        type: 'object',
        properties: {
          args: {
            type: 'array',
            description: sig
              ? `按方法签名顺序传实参：${sig}`
              : '按方法签名顺序传实参数组（无参方法可省略）',
            items: {},
          },
        },
      }
  const policyInfo = resolveMethodPolicyInfo(method.policies, policyCatalog)
  const policyPrefix = method.policies?.length ? `[${method.policies.join(',')}] ` : ''
  const baseDesc = method.description?.trim()
    ? method.description.trim()
    : `${scopeLabel}方法 ${method.name}${sig ?? '()'}`
  return {
    name: `${prefix}${sanitizeToolSegment(method.name)}`,
    description: `${policyPrefix}${baseDesc}`,
    inputSchema,
    annotations: policyInfo.annotations,
  }
}

function resolveMethodArgs(
  input: Record<string, unknown> | undefined,
  meta?: ManifestMethod,
): unknown[] {
  if (!input) return []
  if (Array.isArray(input.args)) return input.args
  if (meta?.paramNames?.length) {
    return meta.paramNames.map((paramName) => input[paramName])
  }
  const keys = Object.keys(input)
  if (!keys.length) return []
  return [input]
}

export function createToolExecutor(
  runtime: Pick<
    Runtime,
    'navigate' | 'current' | 'getPageExposed' | 'on'
  >,
  manifestStore: ManifestStore,
  observationBuffer: ObservationBuffer,
  options: ToolExecutorOptions = {},
): ToolExecutor {
  const hydrationTimeoutMs = options.hydrationTimeoutMs ?? DEFAULT_HYDRATION_TIMEOUT_MS
  const observationTimeoutMs = options.observationTimeoutMs ?? DEFAULT_OBSERVATION_TIMEOUT_MS
  let disposed = false

  /** 轻量互斥锁：串行化写页面状态的调用，避免多 Agent/连点并发改写同一表单 */
  let mutexChain: Promise<void> = Promise.resolve()

  function withMutex<T>(fn: () => Promise<T>): Promise<T> {
    const prev = mutexChain
    let release!: () => void
    mutexChain = new Promise<void>((resolve) => {
      release = resolve
    })
    return prev.then(fn).finally(release)
  }

  function hasExpectedExpose(tag: string, expectedNames: readonly string[]): boolean {
    const live = runtime.getPageExposed(tag)
    if (live && typeof live === 'object') {
      const liveKeys = Object.keys(live).filter((k) => typeof live[k] === 'function')
      if (expectedNames.some((name) => liveKeys.includes(name))) return true
      if (!expectedNames.length && liveKeys.length > 0) return true
    }
    const broadcast = options.getExposedKeys?.(tag) ?? []
    if (expectedNames.some((name) => broadcast.includes(name))) return true
    return false
  }

  function waitForHydration(tag: string, expectedNames: readonly string[]): Promise<void> {
    if (!expectedNames.length || hydrationTimeoutMs <= 0) return Promise.resolve()
    if (hasExpectedExpose(tag, expectedNames)) return Promise.resolve()

    return new Promise((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        off()
        resolve()
      }
      const off = runtime.on('page-exposed-changed', (info) => {
        if (info.tag !== tag) return
        if (expectedNames.some((name) => info.keys.includes(name)) || info.keys.length > 0) {
          done()
        }
      })
      const timer = setTimeout(done, hydrationTimeoutMs)
    })
  }

  const META_TOOLS: McpTool[] = [
    {
      name: 'render',
      description: '打开页面。操作返回目标页方法签名与专属规则（pageContext）。',
      inputSchema: {
        type: 'object',
        properties: {
          tag: {
            type: 'string',
            description: '目标页面 tag，必须取自「可用页面」清单',
          },
          params: { type: 'object' },
          props: { type: 'object' },
        },
        required: ['tag'],
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'call_page_method',
      description:
        '调用当前页面（或指定页面 / 全局 Shell MCP）暴露的方法。args 按方法签名顺序排列。',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string', description: '目标页面 tag；不传表示当前页' },
          name: { type: 'string', description: '方法名，须命中当前页或全局 Shell 暴露列表' },
          args: {
            type: 'array',
            description: '方法实参，按签名顺序排列',
            items: {},
          },
          timeoutMs: { type: 'number' },
        },
        required: ['name'],
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'recall_page_context',
      description:
        '按需召回指定页面的完整上下文（方法参数签名、专属业务规则与数据源），不触发页面跳转。',
      inputSchema: {
        type: 'object',
        properties: {
          tag: { type: 'string', description: '目标页面 tag' },
        },
        required: ['tag'],
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'search_pages',
      description: '按关键词搜索站点可用页面（适用于大站点页面目录检索）。',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '搜索关键词' },
          limit: { type: 'number', description: '最多返回条数（默认 8）' },
        },
        required: ['query'],
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'wait_for_observation',
      description: '等待页面显式上报的数据（page.data）或页面事件（page.emit）。',
      inputSchema: {
        type: 'object',
        properties: {
          page: { type: 'string' },
          match: {
            type: 'object',
            description: '匹配条件：page / source / event / contains',
          },
          timeoutMs: { type: 'number' },
        },
      },
      annotations: { readOnlyHint: true },
    },
  ]

  function listDirectTools(): McpTool[] {
    const tools: McpTool[] = [
      {
        name: 'navigate_page',
        description: '跳转到指定页面并返回目标页上下文（方法与规则）。',
        inputSchema: {
          type: 'object',
          properties: {
            tag: { type: 'string', description: '目标页面 tag' },
            params: { type: 'object' },
            props: { type: 'object' },
          },
          required: ['tag'],
        },
        annotations: { readOnlyHint: false },
      },
      META_TOOLS.find((t) => t.name === 'search_pages')!,
      META_TOOLS.find((t) => t.name === 'recall_page_context')!,
      META_TOOLS.find((t) => t.name === 'wait_for_observation')!,
    ]

    const index = manifestStore.getManifestIndex()
    const policyCatalog = manifestStore.getPolicies()
    for (const method of index.shell?.exposes ?? []) {
      tools.push(methodToDirectTool(SHELL_PREFIX, method, '全局 Shell ', policyCatalog))
    }

    const activeTag = runtime.current?.route.tag
    if (activeTag) {
      const pageMeta = manifestStore.getPage(activeTag)
      const slice = manifestStore.getPageContextSync(activeTag)
      const shellNames = new Set((index.shell?.exposes ?? []).map((m) => m.name))
      const exposedMap = new Map(
        (slice.exposes?.length ? slice.exposes : (pageMeta?.exposes ?? [])).map((m) => [m.name, m]),
      )
      const liveExposed = runtime.getPageExposed(activeTag)
      const liveNames = liveExposed
        ? Object.keys(liveExposed).filter((k) => typeof liveExposed[k] === 'function')
        : []
      const seen = new Set<string>()
      const prefix = `${sanitizeToolSegment(activeTag)}__`

      for (const name of liveNames) {
        if (shellNames.has(name) && !exposedMap.has(name)) continue
        seen.add(name)
        const meta = exposedMap.get(name) ?? { name }
        tools.push(methodToDirectTool(prefix, meta, `页面 <${activeTag}> `, policyCatalog))
      }
      for (const method of slice.exposes ?? []) {
        if (seen.has(method.name)) continue
        seen.add(method.name)
        tools.push(methodToDirectTool(prefix, method, `页面 <${activeTag}> `, policyCatalog))
      }
    }

    return tools
  }

  function findMethodMeta(targetTag: string | undefined, methodName: string): ManifestMethod | undefined {
    if (targetTag) {
      const slice = manifestStore.getPageContextSync(targetTag)
      const fromSlice = slice.exposes?.find((m) => m.name === methodName)
      if (fromSlice) return fromSlice
      const pageMeta = manifestStore.getPage(targetTag)
      const fromPage = pageMeta?.exposes?.find((m) => m.name === methodName)
      if (fromPage) return fromPage
    }
    const index = manifestStore.getManifestIndex()
    return index.shell?.exposes?.find((m) => m.name === methodName)
  }

  function listTools(projection: ToolProjection = 'direct'): McpTool[] {
    if (projection === 'meta') return [...META_TOOLS]
    return listDirectTools()
  }

  async function executeNavigate(args: Record<string, unknown>): Promise<RawToolResult> {
    const tag = typeof args.tag === 'string' ? args.tag.trim() : ''
    if (!tag) return { ok: false, error: '缺少必填参数 tag' }
    const params = args.params && typeof args.params === 'object' ? (args.params as Record<string, unknown>) : undefined
    const props = args.props && typeof args.props === 'object' ? (args.props as Record<string, unknown>) : undefined
    const result = await runtime.navigate({
      tag,
      params: params ?? props,
      props,
      source: 'agent',
      replace: true,
    })
    if (!result.ok) {
      return { ok: false, error: `导航 <${tag}> 失败：${result.detail || result.reason}` }
    }
    const pageContext = await manifestStore.getPageContext(tag)
    const expectedNames = (pageContext.exposes ?? []).map((m) => m.name)
    await waitForHydration(tag, expectedNames)
    return {
      ok: true,
      data: {
        status: 'done',
        target: tag,
        pageContext,
      },
    }
  }

  async function executeCallMethod(
    page: string | undefined,
    methodName: string,
    callArgs: unknown[],
  ): Promise<RawToolResult> {
    if (!methodName) return { ok: false, error: '缺少必填参数 name' }
    const targetTag = page ?? runtime.current?.route.tag
    const exposed = runtime.getPageExposed(targetTag)
    if (!exposed || typeof exposed !== 'object') {
      return {
        ok: false,
        error: `页面 <${targetTag ?? 'unknown'}> 当前没有可调用的暴露方法（可能尚未挂载）`,
      }
    }
    const fn = exposed[methodName]
    if (typeof fn !== 'function') {
      const available = Object.keys(exposed).filter((k) => typeof exposed[k] === 'function')
      return {
        ok: false,
        error: `方法「${methodName}」不存在或不可调用；当前可用：${available.join('、') || '（无）'}`,
      }
    }
    const methodMeta = findMethodMeta(targetTag, methodName)
    const policyInfo = resolveMethodPolicyInfo(methodMeta?.policies, manifestStore.getPolicies())
    try {
      let isAsync = false
      const outcome = await withActivityOrigin('agent', async () => {
        const ret = (fn as (...a: unknown[]) => unknown)(...callArgs)
        if (isPromiseLike(ret)) {
          isAsync = true
          return await ret
        }
        return ret
      })
      return {
        ok: true,
        data: {
          status: 'success',
          target: methodName,
          async: isAsync,
          ...(outcome !== undefined ? { value: outcome } : {}),
          ...(methodMeta?.policies?.length ? { policies: methodMeta.policies } : {}),
          ...(policyInfo.requiresUserConfirmation ? { requiresUserConfirmation: true } : {}),
          ...(policyInfo.resultHints.length ? { policyHint: policyInfo.resultHints.join(' ') } : {}),
        },
      }
    } catch (cause) {
      return {
        ok: false,
        error: cause instanceof Error ? cause.message : String(cause),
      }
    }
  }

  async function callToolRaw(
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<RawToolResult> {
    if (disposed) return { ok: false, error: 'mcp ability 已 dispose' }

    if (name === 'recall_page_context') {
      const tag = typeof args.tag === 'string' ? args.tag.trim() : ''
      if (!tag) return { ok: false, error: '缺少必填参数 tag' }
      const slice = await manifestStore.getPageContext(tag)
      return { ok: true, data: slice }
    }

    if (name === 'search_pages') {
      const query = typeof args.query === 'string' ? args.query : ''
      const limit = typeof args.limit === 'number' ? args.limit : undefined
      return { ok: true, data: manifestStore.searchPages(query, limit) }
    }

    if (name === 'wait_for_observation') {
      const rawMatch = (args.match && typeof args.match === 'object' ? args.match : {}) as ObservationMatch
      const page = typeof args.page === 'string' ? args.page : undefined
      const match: ObservationMatch = { ...rawMatch, ...(page ? { page } : {}) }
      const requestedTimeout = typeof args.timeoutMs === 'number' ? args.timeoutMs : observationTimeoutMs
      const clampedTimeout = Math.min(Math.max(1, requestedTimeout), observationTimeoutMs)
      const res = await observationBuffer.waitForObservation(match, clampedTimeout)
      return { ok: true, data: res }
    }

    if (name === 'render' || name === 'navigate_page') {
      return withMutex(() => executeNavigate(args))
    }

    if (name === 'call_page_method') {
      const methodName = typeof args.name === 'string' ? args.name.trim() : ''
      const page = typeof args.page === 'string' && args.page.trim() ? args.page.trim() : undefined
      const callArgs = Array.isArray(args.args) ? args.args : []
      return withMutex(() => executeCallMethod(page, methodName, callArgs))
    }

    // direct 投影工具：shell__<method> 或 <tag>__<method>
    const index = manifestStore.getManifestIndex()
    if (name.startsWith(SHELL_PREFIX)) {
      const rawMethod = name.slice(SHELL_PREFIX.length)
      const meta = (index.shell?.exposes ?? []).find(
        (m) => sanitizeToolSegment(m.name) === rawMethod || m.name === rawMethod,
      )
      const methodName = meta?.name ?? rawMethod
      const callArgs = resolveMethodArgs(args, meta)
      return withMutex(() => executeCallMethod(undefined, methodName, callArgs))
    }

    const sep = name.indexOf('__')
    if (sep > 0) {
      const rawTag = name.slice(0, sep)
      const rawMethod = name.slice(sep + 2)
      const activeTag = runtime.current?.route.tag
      const matchedPage =
        manifestStore.getManifestIndex().pages.find(
          (p) => sanitizeToolSegment(p.tag) === rawTag || p.tag === rawTag,
        )?.tag ?? activeTag
      const pageMeta = matchedPage ? manifestStore.getPage(matchedPage) : undefined
      const meta = (pageMeta?.exposes ?? []).find(
        (m) => sanitizeToolSegment(m.name) === rawMethod || m.name === rawMethod,
      )
      const methodName = meta?.name ?? rawMethod
      const callArgs = resolveMethodArgs(args, meta)
      return withMutex(() => executeCallMethod(matchedPage, methodName, callArgs))
    }

    return { ok: false, error: `未知的 MCP 工具：${name}` }
  }

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<McpCallResult> {
    return toMcpResult(await callToolRaw(name, args))
  }

  return {
    listTools,
    callToolRaw,
    callTool,
    dispose() {
      disposed = true
    },
  }
}
