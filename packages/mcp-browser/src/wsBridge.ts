// 反向 WebSocket 桥（浏览器端主动连本地 @webassistant/mcp-server）：
// - 默认不自动连接，仅在用户于页面 Dock 主动点击「连接本地 Agent」（或同 Tab 刷新续连）后建立连接；
// - 零 Chrome 插件、零启动参数、零 HTTPS 限制，直接复用用户日常登录态；
// - 严格 1 Agent ↔ 1 Page 独占控制：若收到服务端 `kicked`（控制权被其他页面接管），立刻停止重连并上报原因。
import type { JsonRpcRequest, JsonRpcResponse, ManifestIndex, McpNotification } from '@webassistant/protocol'
import type { BrowserMcpAbility } from './browserMcp.js'

export const DEFAULT_LOCAL_MCP_WS_URL = 'ws://127.0.0.1:19527'
export const WS_BRIDGE_SESSION_STORAGE_KEY = 'wa:mcp-ws-session:v1'

export type WsBridgeStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface WsBridgeState {
  status: WsBridgeStatus
  url: string
  /** 服务端回传的客户端名称（如 cursor-vscode / claude-desktop） */
  clientName: string | null
  /** 服务端版本 */
  serverVersion: string | null
  /** 当前是否有正在执行的本地 Agent RPC 调用 */
  busy: boolean
  /** 最近一次工具调用时间戳（ms） */
  lastActivityAt: number | null
  /** 最近一次收到心跳时间戳（ms） */
  lastHeartbeatAt: number | null
  /** 最近一次心跳往返延迟（ms） */
  latencyMs: number | null
  /** 最近一次错误或被踢下线提示 */
  error: string | null
}

/** 浏览器 → 本地 @webassistant/mcp-server 帧 */
export type BrowserToServerWsFrame =
  | {
      type: 'hello'
      sessionId: string
      origin: string
      url: string
      title: string
      currentTag: string | null
      manifestIndex: ManifestIndex
    }
  | {
      type: 'state'
      sessionId: string
      url: string
      title: string
      currentTag: string | null
    }
  | {
      type: 'rpc_response'
      id: string
      response: JsonRpcResponse
    }
  | {
      type: 'notification'
      notification: McpNotification
    }
  | {
      type: 'ping'
      ts?: number
    }
  | {
      type: 'pong'
      ts?: number
    }

/** 本地 @webassistant/mcp-server → 浏览器 帧 */
export type ServerToBrowserWsFrame =
  | {
      type: 'welcome'
      serverVersion?: string
      clientName?: string | null
    }
  | {
      type: 'rpc_request'
      id: string
      request: JsonRpcRequest
    }
  | {
      type: 'kicked'
      reason?: string
    }
  | {
      type: 'error'
      message: string
      fatal?: boolean
    }
  | {
      type: 'ping'
      ts?: number
    }
  | {
      type: 'pong'
      ts?: number
    }

export interface WebSocketLike {
  readonly readyState: number
  onopen: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onerror: ((ev: unknown) => void) | null
  onclose: ((ev: { code?: number; reason?: string }) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

export type WebSocketConstructorLike = new (url: string) => WebSocketLike

export interface WsBridgeOptions {
  /** 本地 @webassistant/mcp-server WebSocket 地址（缺省 ws://127.0.0.1:19527） */
  url?: string
  /** 可选配对 Token（仅当服务端启用 --token 时需要） */
  token?: string
  /** 暂停拦截回调（返回 true 时拒绝新的 rpc_request） */
  isPaused?: () => boolean
  /** 状态变更回调 */
  onStateChange?: (state: WsBridgeState) => void
  /** 自定义 WebSocket 构造器（供 Node 单测注入） */
  WebSocketImpl?: WebSocketConstructorLike
  /** 自定义页面元信息读取（供单测注入） */
  getPageMeta?: () => { origin: string; url: string; title: string }
  /** 断线重连基础间隔 ms（缺省 1500；0 表示不重连） */
  reconnectBaseMs?: number
  /** 浏览器主动心跳发送间隔 ms（缺省 8000；0 表示关闭主动心跳） */
  heartbeatMs?: number
  /** 浏览器看门狗超时 ms：超过该时间未收到任何服务端消息即判定假死断连（缺省 20000；0 关闭） */
  heartbeatTimeoutMs?: number
}

export interface WsBridgeConnectOverride {
  url?: string
  token?: string
  /** 是否允许在首次建连失败后静默后台重连（刷新续连时可设为 true；手动点击缺省 false 以便立即报出未启动提示） */
  retryOnInitialFailure?: boolean
}

export interface WsBridgeController {
  connect(override?: WsBridgeConnectOverride): void
  disconnect(): void
  getState(): WsBridgeState
  dispose(): void
}

const WS_OPEN = 1

function readOrCreateTabSessionId(): string {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const existing = sessionStorage.getItem(WS_BRIDGE_SESSION_STORAGE_KEY)
      if (existing) return existing
      const created = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      sessionStorage.setItem(WS_BRIDGE_SESSION_STORAGE_KEY, created)
      return created
    } catch {
      // ignore storage errors
    }
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function buildConnectUrl(baseUrl: string, token?: string): string {
  const trimmed = (baseUrl || DEFAULT_LOCAL_MCP_WS_URL).trim()
  if (!token?.trim()) return trimmed
  const sep = trimmed.includes('?') ? '&' : '?'
  return `${trimmed}${sep}token=${encodeURIComponent(token.trim())}`
}

function defaultGetPageMeta(): { origin: string; url: string; title: string } {
  const loc = typeof location !== 'undefined' ? location : undefined
  const doc = typeof document !== 'undefined' ? document : undefined
  return {
    origin: loc?.origin ?? 'null',
    url: loc?.href ?? '',
    title: doc?.title ?? '',
  }
}

export function createWsBridge(
  mcp: Pick<BrowserMcpAbility, 'handleJsonRpc' | 'getManifestIndex' | 'getCurrentPageSnapshot' | 'subscribe'>,
  options: WsBridgeOptions = {},
): WsBridgeController {
  const sessionId = readOrCreateTabSessionId()
  const getPageMeta = options.getPageMeta ?? defaultGetPageMeta
  const reconnectBaseMs = options.reconnectBaseMs ?? 1500
  const heartbeatMs = options.heartbeatMs ?? 8000
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 20_000

  let currentUrl = (options.url ?? DEFAULT_LOCAL_MCP_WS_URL).trim() || DEFAULT_LOCAL_MCP_WS_URL
  let currentToken = options.token?.trim() || ''
  let ws: WebSocketLike | null = null
  let unsubMcp: (() => void) | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectAttempt = 0
  let shouldReconnect = false
  let everConnected = false
  let activeCalls = 0
  let disposed = false

  let state: WsBridgeState = {
    status: 'disconnected',
    url: currentUrl,
    clientName: null,
    serverVersion: null,
    busy: false,
    lastActivityAt: null,
    lastHeartbeatAt: null,
    latencyMs: null,
    error: null,
  }

  function updateState(patch: Partial<WsBridgeState>): void {
    state = { ...state, ...patch }
    if (!disposed) {
      options.onStateChange?.({ ...state })
    }
  }

  function clearReconnectTimer(): void {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  function clearHeartbeatTimers(): void {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (watchdogTimer) {
      clearTimeout(watchdogTimer)
      watchdogTimer = null
    }
  }

  function resetWatchdog(sock: WebSocketLike): void {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer)
      watchdogTimer = null
    }
    if (heartbeatTimeoutMs <= 0 || disposed) return
    watchdogTimer = setTimeout(() => {
      watchdogTimer = null
      if (ws !== sock || disposed) return
      // 看门狗判定服务端假死/半开连接，主动断开并交由 onclose 触发状态更新或重连
      updateState({ error: '心跳超时，与本地 MCP Server 连接已失效' })
      try {
        sock.close(4000, 'heartbeat timeout')
      } catch {
        // ignore
      }
    }, heartbeatTimeoutMs)
  }

  function startHeartbeat(sock: WebSocketLike): void {
    clearHeartbeatTimers()
    resetWatchdog(sock)
    if (heartbeatMs <= 0) return
    heartbeatTimer = setInterval(() => {
      if (ws !== sock || disposed || sock.readyState !== WS_OPEN) return
      sendFrame({ type: 'ping', ts: Date.now() })
    }, heartbeatMs)
  }

  function sendFrame(frame: BrowserToServerWsFrame): void {
    if (!ws || ws.readyState !== WS_OPEN) return
    try {
      ws.send(JSON.stringify(frame))
    } catch {
      // ignore send errors on closing socket
    }
  }

  function sendStateFrame(): void {
    const meta = getPageMeta()
    sendFrame({
      type: 'state',
      sessionId,
      url: meta.url,
      title: meta.title,
      currentTag: mcp.getCurrentPageSnapshot()?.tag ?? null,
    })
  }

  function detachSocket(): void {
    clearHeartbeatTimers()
    if (ws) {
      ws.onopen = null
      ws.onmessage = null
      ws.onerror = null
      ws.onclose = null
      try {
        ws.close(1000, 'client disconnect')
      } catch {
        // ignore
      }
      ws = null
    }
    unsubMcp?.()
    unsubMcp = null
  }

  function scheduleReconnect(): void {
    if (disposed || !shouldReconnect || reconnectBaseMs <= 0) return
    clearReconnectTimer()
    const delay = Math.min(reconnectBaseMs * Math.pow(2, reconnectAttempt), 10_000)
    reconnectAttempt += 1
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (!disposed && shouldReconnect) {
        openSocket()
      }
    }, delay)
  }

  async function handleRpcRequest(id: string, request: JsonRpcRequest): Promise<void> {
    if (options.isPaused?.()) {
      sendFrame({
        type: 'rpc_response',
        id,
        response: {
          jsonrpc: '2.0',
          id: request.id ?? null,
          error: {
            code: -32001,
            message: '本地 Agent 接管已被用户在页面端暂停',
          },
        },
      })
      return
    }
    activeCalls += 1
    updateState({ busy: true, lastActivityAt: Date.now() })
    try {
      const response = await mcp.handleJsonRpc(request)
      sendFrame({ type: 'rpc_response', id, response })
    } catch (err) {
      sendFrame({
        type: 'rpc_response',
        id,
        response: {
          jsonrpc: '2.0',
          id: request.id ?? null,
          error: {
            code: -32603,
            message: err instanceof Error ? err.message : String(err),
          },
        },
      })
    } finally {
      activeCalls = Math.max(0, activeCalls - 1)
      updateState({ busy: activeCalls > 0, lastActivityAt: Date.now() })
    }
  }

  function openSocket(): void {
    if (disposed) return
    detachSocket()
    clearReconnectTimer()

    const WsCtor =
      options.WebSocketImpl ??
      (typeof WebSocket !== 'undefined' ? (WebSocket as unknown as WebSocketConstructorLike) : undefined)
    if (!WsCtor) {
      updateState({
        status: 'error',
        error: '当前运行环境不支持 WebSocket',
      })
      return
    }

    updateState({
      status: 'connecting',
      url: currentUrl,
      error: null,
    })

    let sock: WebSocketLike
    try {
      sock = new WsCtor(buildConnectUrl(currentUrl, currentToken))
    } catch (err) {
      updateState({
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      })
      return
    }
    ws = sock

    sock.onopen = () => {
      if (ws !== sock || disposed) return
      const meta = getPageMeta()
      sendFrame({
        type: 'hello',
        sessionId,
        origin: meta.origin,
        url: meta.url,
        title: meta.title,
        currentTag: mcp.getCurrentPageSnapshot()?.tag ?? null,
        manifestIndex: mcp.getManifestIndex(),
      })

      unsubMcp?.()
      unsubMcp = mcp.subscribe((notification) => {
        if (ws !== sock || disposed) return
        if (notification.method === 'notifications/tools/list_changed') {
          sendStateFrame()
        }
        sendFrame({ type: 'notification', notification })
      })
    }

    sock.onmessage = (ev) => {
      if (ws !== sock || disposed) return
      resetWatchdog(sock)
      let frame: ServerToBrowserWsFrame | null = null
      try {
        frame = JSON.parse(String(ev.data)) as ServerToBrowserWsFrame
      } catch {
        return
      }
      if (!frame || typeof frame !== 'object') return

      switch (frame.type) {
        case 'welcome': {
          everConnected = true
          reconnectAttempt = 0
          shouldReconnect = true
          startHeartbeat(sock)
          updateState({
            status: 'connected',
            clientName: frame.clientName ?? null,
            serverVersion: frame.serverVersion ?? null,
            lastHeartbeatAt: Date.now(),
            error: null,
          })
          break
        }
        case 'rpc_request': {
          void handleRpcRequest(frame.id, frame.request)
          break
        }
        case 'ping': {
          sendFrame({ type: 'pong', ts: frame.ts })
          updateState({ lastHeartbeatAt: Date.now() })
          break
        }
        case 'pong': {
          const now = Date.now()
          const rtt = typeof frame.ts === 'number' ? Math.max(0, now - frame.ts) : state.latencyMs
          updateState({ lastHeartbeatAt: now, latencyMs: rtt })
          break
        }
        case 'kicked': {
          // 1 Agent 仅控 1 Page：控制权移交给其他页面或服务端停止监听，禁止自动抢回
          shouldReconnect = false
          clearReconnectTimer()
          detachSocket()
          updateState({
            status: 'disconnected',
            clientName: null,
            serverVersion: null,
            busy: false,
            lastHeartbeatAt: null,
            latencyMs: null,
            error: frame.reason || '控制权已移交至其他页面，本页已自动断开',
          })
          break
        }
        case 'error': {
          if (frame.fatal) {
            shouldReconnect = false
            clearReconnectTimer()
            detachSocket()
          }
          updateState({
            status: frame.fatal ? 'error' : state.status,
            clientName: frame.fatal ? null : state.clientName,
            busy: false,
            error: frame.message,
          })
          break
        }
      }
    }

    sock.onerror = () => {
      // onclose 会紧随其后统一处理状态与重连
    }

    sock.onclose = () => {
      if (ws !== sock || disposed) return
      clearHeartbeatTimers()
      ws = null
      unsubMcp?.()
      unsubMcp = null
      activeCalls = 0

      if (shouldReconnect) {
        updateState({
          status: 'connecting',
          clientName: null,
          busy: false,
          latencyMs: null,
          error: everConnected ? '与本地 MCP Server 断开，正在重连…' : null,
        })
        scheduleReconnect()
      } else {
        updateState({
          status: 'error',
          clientName: null,
          serverVersion: null,
          busy: false,
          lastHeartbeatAt: null,
          latencyMs: null,
          error:
            state.error ??
            `未检测到处于监听模式的本地 @webassistant/mcp-server（${currentUrl}），请先让 Agent 调用 start_listening 后再点击连接`,
        })
      }
    }
  }

  return {
    connect(override = {}) {
      if (disposed) return
      if (override.url !== undefined) {
        currentUrl = override.url.trim() || DEFAULT_LOCAL_MCP_WS_URL
      }
      if (override.token !== undefined) {
        currentToken = override.token.trim()
      }
      everConnected = false
      reconnectAttempt = 0
      shouldReconnect = Boolean(override.retryOnInitialFailure)
      openSocket()
    },
    disconnect() {
      shouldReconnect = false
      everConnected = false
      reconnectAttempt = 0
      activeCalls = 0
      clearReconnectTimer()
      detachSocket()
      updateState({
        status: 'disconnected',
        clientName: null,
        serverVersion: null,
        busy: false,
        lastHeartbeatAt: null,
        latencyMs: null,
        error: null,
      })
    },
    getState() {
      return { ...state }
    },
    dispose() {
      if (disposed) return
      disposed = true
      shouldReconnect = false
      clearReconnectTimer()
      detachSocket()
    },
  }
}
