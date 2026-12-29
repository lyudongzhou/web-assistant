// 本地客户端 MCP 状态机与接入配置纯逻辑（零 Vue 依赖，便于单测）。
import type { McpTool } from '@webassistant/protocol'

/**
 * 宿主部署模式：
 * - `'server'`（默认）：仅连服务端 `agent-server`
 * - `'local'`：纯本地客户端 Agent 模式（不连 `agent-server`，自动开启 WebMCP 与同源桥）
 * - `'both'`：两者都允许（检测到本地客户端 MCP 时优先自动最小化，未检测到时默认服务端对话，支持随时切换）
 */
export type AgentProviderMode = 'server' | 'local' | 'both'

export type LocalMcpConnectionStatus = 'disabled' | 'listening' | 'ready' | 'active' | 'paused'

export type LocalMcpTransport = 'ws' | 'webmcp' | 'bridge' | null

export type LocalMcpWsStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface LocalMcpState {
  status: LocalMcpConnectionStatus
  transport: LocalMcpTransport
  registeredToolCount: number
  busy: boolean
  lastActivityAt: number | null
  tools: McpTool[]
  /** 反向 WebSocket 连接状态 */
  wsStatus: LocalMcpWsStatus
  /** 反向 WebSocket 地址（缺省 ws://127.0.0.1:19527） */
  wsUrl: string
  /** 已连接的本地 Agent 名称（如 cursor-vscode / claude-desktop） */
  clientName: string | null
  /** 最近一次心跳时间戳（ms） */
  lastHeartbeatAt: number | null
  /** 最近一次心跳 RTT 延迟（ms） */
  latencyMs: number | null
  /** 连接失败或被其他页面接管（kicked）时的提示 */
  error: string | null
  /** 当前站点声明的方法执行策略字典（用于渲染自定义策略徽章） */
  policies?: Record<string, { label: string; prompt: string }>
}

/** Dock 四态视图：本地已对接 / 服务端对话 / 本地监听引导 / 本地已暂停 */
export type DockRuntimeView =
  | 'local-connected'
  | 'server-chat'
  | 'local-listening'
  | 'local-paused'

export const LOCAL_MCP_PAUSED_STORAGE_KEY = 'wa:local-mcp-paused:v1'
export const LOCAL_MCP_WS_AUTHORIZED_KEY = 'wa:local-mcp-ws-authorized:v1'
export const DEFAULT_LOCAL_MCP_WS_URL = 'ws://127.0.0.1:19527'

export function createInitialLocalMcpState(
  enabled: boolean,
  paused = false,
  wsUrl = DEFAULT_LOCAL_MCP_WS_URL,
): LocalMcpState {
  return {
    status: !enabled ? 'disabled' : paused ? 'paused' : 'listening',
    transport: null,
    registeredToolCount: 0,
    busy: false,
    lastActivityAt: null,
    tools: [],
    wsStatus: 'disconnected',
    wsUrl,
    clientName: null,
    lastHeartbeatAt: null,
    latencyMs: null,
    error: null,
  }
}

export function isLocalMcpConnected(status: LocalMcpConnectionStatus): boolean {
  return status === 'ready' || status === 'active'
}

/**
 * 推导 Dock 当前应展示的运行态（四态核心规则）：
 * 1. 允许本地模式且已对接（ready / active）且未手动强切到服务端 → `'local-connected'`
 * 2. 若仅本地模式：已暂停 → `'local-paused'`，否则 → `'local-listening'`
 * 3. 若双模式（both）：用户手动切到本地视图 → `'local-listening'`（未暂停时），否则回落 `'server-chat'`
 * 4. 仅服务端模式（server）：始终 `'server-chat'`
 */
export function resolveDockRuntimeView(input: {
  provider: AgentProviderMode
  localStatus: LocalMcpConnectionStatus
  preferredView: 'auto' | 'server' | 'local'
}): DockRuntimeView {
  const { provider, localStatus, preferredView } = input
  if (provider === 'server') return 'server-chat'

  if (isLocalMcpConnected(localStatus)) {
    if (provider === 'both' && preferredView === 'server') return 'server-chat'
    return 'local-connected'
  }

  if (provider === 'local') {
    return localStatus === 'paused' ? 'local-paused' : 'local-listening'
  }

  // provider === 'both' 且当前未对接本地客户端 MCP
  if (preferredView === 'local') {
    return localStatus === 'paused' ? 'local-paused' : 'local-listening'
  }
  return 'server-chat'
}

export function readLocalPausedFlag(storageKey = LOCAL_MCP_PAUSED_STORAGE_KEY): boolean {
  if (typeof sessionStorage === 'undefined') return false
  try {
    return sessionStorage.getItem(storageKey) === '1'
  } catch {
    return false
  }
}

export function writeLocalPausedFlag(paused: boolean, storageKey = LOCAL_MCP_PAUSED_STORAGE_KEY): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    if (paused) sessionStorage.setItem(storageKey, '1')
    else sessionStorage.removeItem(storageKey)
  } catch {
    // 隐私模式或禁存储环境忽略
  }
}

export function readLocalWsAuthorizedFlag(storageKey = LOCAL_MCP_WS_AUTHORIZED_KEY): boolean {
  if (typeof sessionStorage === 'undefined') return false
  try {
    return sessionStorage.getItem(storageKey) === '1'
  } catch {
    return false
  }
}

export function writeLocalWsAuthorizedFlag(
  authorized: boolean,
  storageKey = LOCAL_MCP_WS_AUTHORIZED_KEY,
): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    if (authorized) sessionStorage.setItem(storageKey, '1')
    else sessionStorage.removeItem(storageKey)
  } catch {
    // ignore storage errors
  }
}

/** 生成收敛版 @webassistant/mcp-server 标准配置（推荐：零 DOM 权限、1 Agent 独占 1 页面） */
export function buildWebAssistantMcpConfig(options?: { port?: number; token?: string }): string {
  const args = ['-y', '@webassistant/mcp-server']
  if (options?.port && options.port !== 19527) {
    args.push(`--port=${options.port}`)
  }
  if (options?.token?.trim()) {
    args.push(`--token=${options.token.trim()}`)
  }
  return JSON.stringify(
    {
      mcpServers: {
        webassistant: {
          command: 'npx',
          args,
        },
      },
    },
    null,
    2,
  )
}

/** 生成免插件 Chrome DevTools MCP 标准配置（实验性备用：原生 W3C WebMCP） */
export function buildChromeDevToolsMcpConfig(browserUrl?: string): string {
  const args = [
    '-y',
    'chrome-devtools-mcp@latest',
    '--categoryExperimentalWebmcp',
    ...(browserUrl ? [`--browserUrl=${browserUrl}`] : ['--chromeArg=--enable-features=WebMCP']),
  ]
  return JSON.stringify(
    {
      mcpServers: {
        'chrome-devtools': {
          command: 'npx',
          args,
        },
      },
    },
    null,
    2,
  )
}

/** 生成当前页面的示例提示词，方便用户在 Cursor / Claude 中直接复制发第一句话 */
export function buildLocalAgentPromptHint(pageUrl: string, currentTag?: string | null): string {
  const target = pageUrl || '当前页面'
  if (currentTag) {
    return `我已连接 ${target}（<${currentTag}>），请先调用 get_site_rules 查看规则，再帮我完成……`
  }
  return `我已连接 ${target}，请先调用 get_site_rules 查看规则，再帮我完成……`
}
