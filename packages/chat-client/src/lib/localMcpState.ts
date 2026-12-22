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

export type LocalMcpTransport = 'webmcp' | 'bridge' | null

export interface LocalMcpState {
  status: LocalMcpConnectionStatus
  transport: LocalMcpTransport
  registeredToolCount: number
  busy: boolean
  lastActivityAt: number | null
  tools: McpTool[]
}

/** Dock 四态视图：本地已对接 / 服务端对话 / 本地监听引导 / 本地已暂停 */
export type DockRuntimeView =
  | 'local-connected'
  | 'server-chat'
  | 'local-listening'
  | 'local-paused'

export const LOCAL_MCP_PAUSED_STORAGE_KEY = 'wa:local-mcp-paused:v1'

export function createInitialLocalMcpState(enabled: boolean, paused = false): LocalMcpState {
  return {
    status: !enabled ? 'disabled' : paused ? 'paused' : 'listening',
    transport: null,
    registeredToolCount: 0,
    busy: false,
    lastActivityAt: null,
    tools: [],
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

/** 生成免插件 Chrome DevTools MCP 标准配置（Cursor / Claude Desktop / Claude Code 通用） */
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
  const target = pageUrl || '当前业务系统页面'
  if (currentTag) {
    return `请打开 ${target}（当前页 <${currentTag}>），先调用 list_webmcp_tools 查看页面已注册的业务工具，然后帮我完成……`
  }
  return `请打开 ${target}，先调用 list_webmcp_tools 查看页面已注册的业务工具，然后帮我完成……`
}
