// 标准 MCP stdio Server（JSON-RPC 2.0，换行分隔）：
// - 严格收敛权限：只暴露当前已连接页面的语义业务工具、站点规则与 MCP Resources，
//   绝不暴露通用 DOM click / fill / evaluate_script / screenshot 等越权能力；
// - 严格 1 Agent ↔ 1 Page：无页面连接时返回明确引导，不擅自打开浏览器。
import readline from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  McpCallResult,
  McpNotification,
  McpTool,
} from '@webassistant/protocol'
import type { BrowserSessionHub } from './sessionHub.js'

export const MCP_PROTOCOL_VERSION = '2025-03-26'
export const MCP_SERVER_NAME = '@webassistant/mcp-server'
export const MCP_SERVER_VERSION = '0.2.3'

const SERVER_INSTRUCTIONS = [
  '你是连接在 WebAssistant 语义业务工作台上的受控 MCP 助手。',
  '1. 【工具边界·严禁混用】当前目标页面由 webassistant MCP 独占托管，全程只能使用本 MCP 提供的语义工具，严禁混用 chrome-devtools / playwright / puppeteer 等外部浏览器自动化工具（不要调 take_snapshot、click、fill、evaluate_script 等底层 DOM 工具查看状态或代点按钮）。',
  '2. 【按需监听·单页独占】本服务默认启动时不占用本地端口（避免多窗口冲突）。首次操作网页前，先调用 start_listening 进入监听模式，并提示用户到目标业务网页右下角 Dock 点击「连接」完成接入；同一时刻仅独占控制 1 个页面，任务彻底结束时可调用 stop_listening 释放端口。',
  '3. 【标准业务流程】页面连接成功后：第一步调用 get_site_rules({})，一次拿到 globalRules、pageRules、policies（方法执行策略说明）、recentObservations、可用页面目录 pages、全局壳方法 shellMethods 与当前页方法 currentPageMethods；第二步用 navigate_page({ tag }) 切页，或直接用 call_page_method({ name, args }) 调用对应方法。',
  '4. 【执行策略与确认红线】严格遵守 get_site_rules 返回的 policies 策略说明与方法上的 policies 标签：标为 read/auto 的方法可直接执行或批量调用；标为 confirm 或返回 requiresUserConfirmation: true 的方法只负责预填参数/打开确认界面，调用完成后必须立即停止，向用户说明已预填内容并提示在页面人工确认。',
].join('\n')

/** 固定 9 个收敛语义工具：从启动第 0 秒即稳定暴露，不依赖 MCP 客户端动态刷新 tools/list */
const STATIC_TOOLS: McpTool[] = [
  {
    name: 'start_listening',
    description:
      '开启本地 WebSocket 监听模式（默认 ws://127.0.0.1:19527），等待用户在目标业务网页右下角 Dock 点击「一键连接本地 Agent」。启动时不默认占端口，操作网页前请先调用本工具。',
    inputSchema: {
      type: 'object',
      properties: {
        port: {
          type: 'number',
          description: '可选监听端口（不传则使用默认端口 19527）',
        },
      },
    },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'stop_listening',
    description:
      '关闭本地 WebSocket 监听并断开当前受控页面，立即释放本地端口（释放后其他 Agent 窗口可监听）。',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'get_connection_status',
    description:
      '查看当前监听状态、已通过 WebSocket 独占连接的浏览器页面信息以及双向心跳健康状态（lastPongAt / rttMs）。请勿改用 chrome-devtools 等外部工具。',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_site_rules',
    description:
      '一次获取当前已连接站点的全局安全红线（globalRules）、当前页规则（pageRules）、用户本地规则（userRules）、最近页面观察（recentObservations，含 active-mcp-tree.shell.layoutMode）、可用页面目录（pages）以及可调用方法签名（shellMethods 与 currentPageMethods）。只需调用一次即可掌握全部上下文，切勿重复循环调用。',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'navigate_page',
    description:
      '跳转到站点 manifest 中声明的合法业务页面（不能跳任意外部网址），并返回目标页上下文（方法签名与专属规则）。',
    inputSchema: {
      type: 'object',
      properties: {
        tag: {
          type: 'string',
          description: '目标页面 tag，必须取自 get_site_rules 返回的 pages 目录或 search_pages 结果',
        },
        params: { type: 'object', description: '可选路由参数' },
        props: { type: 'object', description: '可选页面属性' },
      },
      required: ['tag'],
    },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'call_page_method',
    description:
      '调用当前页面或全局 Shell 暴露的语义业务方法（如 openOverlay、updateOverlay、listOverlays、setLayoutMode、openCreateDrawer、openEditDialog、focusLowStock 等）。name 须取自 shellMethods 或 currentPageMethods，args 按方法签名顺序传实参数组。',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: '方法名（如 openOverlay、openCreateDrawer、focusLowStock）',
        },
        args: {
          type: 'array',
          description: '按方法签名顺序传入的实参数组（无参方法可传 [] 或省略）',
          items: {},
        },
        page: {
          type: 'string',
          description: '可选目标页面 tag；不传表示当前激活页或全局 Shell',
        },
        timeoutMs: {
          type: 'number',
          description: '可选超时时间（毫秒）',
        },
      },
      required: ['name'],
    },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'search_pages',
    description: '按关键词搜索当前站点可用业务页面（适用于大站点页面目录检索）。',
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
    name: 'recall_page_context',
    description:
      '按需召回指定业务页面的完整上下文（方法参数签名、专属业务规则与数据源），不触发页面跳转。',
    inputSchema: {
      type: 'object',
      properties: {
        tag: { type: 'string', description: '目标页面 tag（取自 pages 目录）' },
      },
      required: ['tag'],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'wait_for_observation',
    description: '等待页面显式上报的数据（page.data）或页面事件（page.emit）。',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'string', description: '可选页面 tag' },
        match: {
          type: 'object',
          description: '匹配条件：page / source / event / contains',
        },
        timeoutMs: { type: 'number', description: '可选超时时间（毫秒）' },
      },
    },
    annotations: { readOnlyHint: true },
  },
]

const NOT_CONNECTED_HINT =
  '当前没有已连接的浏览器页面。请先在目标业务网页右下角的 WebAssistant Dock 点击「连接本地 Agent」（默认连接 ws://127.0.0.1:19527），待胶囊显示已连接后再重试。'

export interface McpStdioServerOptions {
  hub: BrowserSessionHub
  input?: Readable
  output?: Writable
  log?: (message: string) => void
}

export interface McpStdioServer {
  start(): void
  stop(): void
  sendNotification(notification: McpNotification): void
  handleRequest(request: JsonRpcRequest): Promise<JsonRpcResponse | null>
}

function rpcOk(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

function rpcErr(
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

function textResult(data: unknown, isError = false): McpCallResult {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
  return isError
    ? { isError: true, content: [{ type: 'text', text }] }
    : { content: [{ type: 'text', text }], structuredContent: data }
}

export function createMcpStdioServer(options: McpStdioServerOptions): McpStdioServer {
  const { hub } = options
  const input = options.input ?? process.stdin
  const output = options.output ?? process.stdout
  const log = options.log ?? (() => undefined)

  let rl: readline.Interface | null = null
  let initialized = false

  function writeMessage(payload: unknown): void {
    try {
      output.write(`${JSON.stringify(payload)}\n`)
    } catch {
      // ignore broken pipe on shutdown
    }
  }

  function sendNotification(notification: McpNotification): void {
    if (!initialized) return
    writeMessage(notification)
  }

  async function listAllTools(): Promise<McpTool[]> {
    return [...STATIC_TOOLS]
  }

  async function readBrowserResourceJson(uri: string): Promise<unknown> {
    const resp = await hub.callBrowserRpc({
      jsonrpc: '2.0',
      id: `read-${uri}`,
      method: 'resources/read',
      params: { uri },
    })
    if ('error' in resp) return null
    const contents = (resp.result as { contents?: Array<{ text?: string }> } | undefined)?.contents
    const text = contents?.[0]?.text
    if (!text) return null
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }

  function buildNotConnectedHint(): string {
    const endpoint = hub.getListeningEndpoint()
    if (!endpoint) {
      return '当前尚未进入监听模式。请先调用 start_listening 开启本地监听，再提示用户到目标网页右下角 Dock 点击「一键连接本地 Agent」。'
    }
    return `已处于监听模式（ws://${endpoint.host}:${endpoint.port}），但尚未有浏览器页面接入。请提示用户在目标业务网页右下角的 WebAssistant Dock 点击「一键连接本地 Agent」，待胶囊显示已连接后再重试。`
  }

  async function handleBuiltinTool(
    name: string,
    toolArgs: Record<string, unknown>,
  ): Promise<McpCallResult | null> {
    if (name === 'start_listening') {
      const requestedPort =
        typeof toolArgs.port === 'number' && Number.isFinite(toolArgs.port)
          ? toolArgs.port
          : undefined
      try {
        const alreadyListening = hub.isListening()
        const endpoint = await hub.start(requestedPort)
        const activeSession = hub.getActiveSession()
        return textResult({
          listening: true,
          alreadyListening,
          endpoint: `ws://${endpoint.host}:${endpoint.port}`,
          connected: Boolean(activeSession),
          session: activeSession
            ? {
                sessionId: activeSession.sessionId,
                url: activeSession.url,
                title: activeSession.title,
                currentTag: activeSession.currentTag,
              }
            : null,
          nextStep: activeSession
            ? '已有浏览器页面接入，可直接调用 get_site_rules 查看规则并执行业务操作。'
            : `已进入监听模式（ws://${endpoint.host}:${endpoint.port}），请提示用户前往目标业务页面右下角 Dock 点击「本地 Agent」→「一键连接本地 Agent」，连接成功后再继续。`,
        })
      } catch (err) {
        return textResult(err instanceof Error ? err.message : String(err), true)
      }
    }

    if (name === 'stop_listening') {
      const wasListening = hub.isListening()
      await hub.close('本地 Agent 已结束监听，连接已断开')
      return textResult({
        listening: false,
        wasListening,
        message: wasListening
          ? '已关闭本地 WebSocket 监听并释放端口，如需再次操作网页请重新调用 start_listening。'
          : '当前未处于监听状态。',
      })
    }

    const session = hub.getActiveSession()

    if (name === 'get_connection_status') {
      const endpoint = hub.getListeningEndpoint()
      const heartbeat = hub.getHeartbeat()
      if (!session) {
        return textResult({
          listening: Boolean(endpoint),
          endpoint: endpoint ? `ws://${endpoint.host}:${endpoint.port}` : null,
          connected: false,
          heartbeat,
          message: buildNotConnectedHint(),
        })
      }
      const tools = await listAllTools()
      return textResult({
        listening: true,
        endpoint: endpoint ? `ws://${endpoint.host}:${endpoint.port}` : null,
        connected: true,
        heartbeat,
        session: {
          sessionId: session.sessionId,
          origin: session.origin,
          url: session.url,
          title: session.title,
          currentTag: session.currentTag,
          connectedAt: session.connectedAt,
        },
        availableToolCount: tools.length,
        availableTools: tools.map((t) => t.name),
      })
    }

    if (name === 'get_site_rules') {
      if (!session) {
        return textResult(buildNotConnectedHint(), true)
      }
      const [currentPage, recentObservations, userRules] = await Promise.all([
        readBrowserResourceJson('webmcp://page/current').catch(() => null),
        readBrowserResourceJson('webmcp://observations/recent').catch(() => null),
        readBrowserResourceJson('webmcp://user-rules').catch(() => null),
      ])
      const globalRules = session.manifestIndex?.rules ?? []
      const pageRules =
        currentPage && typeof currentPage === 'object' && 'rules' in currentPage
          ? (currentPage as { rules?: unknown }).rules
          : []
      const compactSig = (sig?: string): string | undefined => {
        if (!sig) return undefined
        const arrow = sig.indexOf(' => ')
        return arrow > 0 && sig.length - arrow > 40 ? sig.slice(0, arrow) : sig
      }
      const rawCurrentPageMethods =
        currentPage && typeof currentPage === 'object' && 'exposes' in currentPage
          ? (currentPage as {
              exposes?: Array<{
                name: string
                signature?: string
                description?: string
                policies?: string[]
              }>
            }).exposes
          : []
      const currentPageMethods = Array.isArray(rawCurrentPageMethods)
        ? rawCurrentPageMethods.map((m) => ({
            name: m.name,
            ...(m.signature ? { signature: compactSig(m.signature) } : {}),
            ...(m.description ? { description: m.description } : {}),
            ...(m.policies?.length ? { policies: m.policies } : {}),
          }))
        : []
      const shellMethods = (session.manifestIndex?.shell?.exposes ?? []).map((m) => ({
        name: m.name,
        ...(m.signature ? { signature: compactSig(m.signature) } : {}),
        ...(m.description ? { description: m.description } : {}),
        ...(m.policies?.length ? { policies: m.policies } : {}),
      }))
      const rawPolicies = session.manifestIndex?.policies ?? {}
      const policies = Object.fromEntries(
        Object.entries(rawPolicies).map(([key, def]) => [
          key,
          {
            label: def.label,
            prompt: def.prompt,
            ...(def.requiresUserConfirmation ? { requiresUserConfirmation: true } : {}),
          },
        ]),
      )
      const pages = (session.manifestIndex?.pages ?? []).map((p) => ({
        tag: p.tag,
        title: p.title,
        path: p.path,
        exposeNames: p.exposeNames ?? [],
      }))
      return textResult({
        site: {
          origin: session.origin,
          url: session.url,
          title: session.title,
          currentTag: session.currentTag,
        },
        globalRules,
        pageRules: pageRules ?? [],
        userRules: userRules ?? [],
        ...(Object.keys(policies).length ? { policies } : {}),
        recentObservations: recentObservations ?? [],
        shellMethods,
        currentPageMethods: currentPageMethods ?? [],
        pages,
        boundary:
          '严禁混用 chrome-devtools / playwright 等外部浏览器工具；跳转页面请用 navigate_page({ tag })，执行全局 Shell 或当前页方法请用 call_page_method({ name, args })。',
        reminder:
          '请严格遵守以上规则与 policies 策略说明；标为 confirm 或返回 requiresUserConfirmation 的工具只负责预填参数，完成后必须停下提示用户在页面人工确认。',
      })
    }

    return null
  }

  async function handleRequest(request: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    const hasId = request.id !== undefined
    const id = request.id ?? null
    const params = request.params ?? {}

    // 通知（无 id）无需回包
    if (!hasId) {
      if (request.method === 'notifications/initialized') {
        initialized = true
      }
      return null
    }

    try {
      switch (request.method) {
        case 'initialize': {
          initialized = true
          const clientInfo = params.clientInfo as { name?: string } | undefined
          if (clientInfo?.name) {
            hub.setClientName(clientInfo.name)
          }
          return rpcOk(id, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: true },
              resources: { listChanged: true },
            },
            serverInfo: {
              name: MCP_SERVER_NAME,
              version: MCP_SERVER_VERSION,
            },
            instructions: SERVER_INSTRUCTIONS,
          })
        }

        case 'ping':
          return rpcOk(id, {})

        case 'tools/list': {
          const tools = await listAllTools()
          return rpcOk(id, { tools })
        }

        case 'tools/call': {
          const toolName = typeof params.name === 'string' ? params.name : ''
          if (!toolName) return rpcErr(id, -32602, 'tools/call requires params.name')
          const toolArgs =
            params.arguments && typeof params.arguments === 'object'
              ? (params.arguments as Record<string, unknown>)
              : {}

          const builtin = await handleBuiltinTool(toolName, toolArgs)
          if (builtin) return rpcOk(id, builtin)

          if (!hub.getActiveSession()) {
            return rpcOk(id, textResult(buildNotConnectedHint(), true))
          }

          const resp = await hub.callBrowserRpc({
            jsonrpc: '2.0',
            id,
            method: 'tools/call',
            params: {
              name: toolName,
              arguments:
                params.arguments && typeof params.arguments === 'object'
                  ? (params.arguments as Record<string, unknown>)
                  : {},
            },
          })
          return 'error' in resp ? rpcErr(id, resp.error.code, resp.error.message, resp.error.data) : rpcOk(id, resp.result)
        }

        case 'resources/list': {
          if (!hub.getActiveSession()) {
            return rpcOk(id, { resources: [] })
          }
          const resp = await hub.callBrowserRpc({
            jsonrpc: '2.0',
            id,
            method: 'resources/list',
          })
          return 'error' in resp ? rpcErr(id, resp.error.code, resp.error.message, resp.error.data) : rpcOk(id, resp.result)
        }

        case 'resources/read': {
          if (!hub.getActiveSession()) {
            return rpcErr(id, -32002, buildNotConnectedHint())
          }
          const uri = typeof params.uri === 'string' ? params.uri : ''
          if (!uri) return rpcErr(id, -32602, 'resources/read requires params.uri')
          const resp = await hub.callBrowserRpc({
            jsonrpc: '2.0',
            id,
            method: 'resources/read',
            params: { uri },
          })
          return 'error' in resp ? rpcErr(id, resp.error.code, resp.error.message, resp.error.data) : rpcOk(id, resp.result)
        }

        default:
          return rpcErr(id, -32601, `Method not found: ${request.method}`)
      }
    } catch (err) {
      return rpcErr(id, -32603, err instanceof Error ? err.message : String(err))
    }
  }

  return {
    start() {
      if (rl) return
      rl = readline.createInterface({ input, crlfDelay: Infinity })
      rl.on('line', (line) => {
        const trimmed = line.trim()
        if (!trimmed) return
        let req: JsonRpcRequest
        try {
          req = JSON.parse(trimmed) as JsonRpcRequest
        } catch {
          writeMessage(rpcErr(null, -32700, 'Parse error'))
          return
        }
        void handleRequest(req).then((resp) => {
          if (resp) writeMessage(resp)
        })
      })
    },

    stop() {
      rl?.close()
      rl = null
    },

    sendNotification,
    handleRequest,
  }
}
