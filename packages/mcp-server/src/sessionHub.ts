// 本地反向 WebSocket 会话中心（按需监听模式 + 双向心跳）：
// - 启动时默认不占用任何端口，仅在 Agent 调用 `start_listening` 时绑定 127.0.0.1（默认 19527）；
// - 严格遵守「1 Agent 仅控制 1 Page」独占原则：
//     同一时刻只维护一个 activeSession；
//     若新页面发起连接，自动向旧页面发送 `kicked` 帧并关闭旧连接，保证不会出现多页并行冲突；
// - 双向心跳：服务端每 6s 发 ping(ts) 并统计 RTT，浏览器也可主动发 ping(ts) 由服务端立即回 pong(ts)。
import { WebSocketServer, type WebSocket } from 'ws'
import type { IncomingMessage, Server as HttpServer } from 'node:http'
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  ManifestIndex,
  McpNotification,
} from '@webassistant/protocol'

export const DEFAULT_WS_HOST = '127.0.0.1'
export const DEFAULT_WS_PORT = 19527

export interface ConnectedBrowserSession {
  sessionId: string
  origin: string
  url: string
  title: string
  currentTag: string | null
  manifestIndex: ManifestIndex | null
  connectedAt: number
}

export interface HeartbeatSnapshot {
  lastPongAt: number | null
  rttMs: number | null
}

export interface BrowserSessionHubOptions {
  host?: string
  port?: number
  /** 可选配对 Token（仅当指定时校验 URL query `?token=...`） */
  token?: string
  /** 可选允许的浏览器 Origin 白名单（空数组表示允许任意已点击连接的 Origin） */
  allowOrigins?: string[]
  /** 服务端版本号（回传给浏览器 Dock 展示） */
  serverVersion?: string
  /** 服务端心跳间隔 ms（缺省 6000；0 表示关闭心跳） */
  heartbeatMs?: number
  /** 收到浏览器通知（tools/list_changed、resources/updated）时回调 */
  onNotification?: (notification: McpNotification) => void
  /** 活跃页面变更（建连 / 切页 / 断开）时回调 */
  onSessionChange?: (session: ConnectedBrowserSession | null) => void
  /** 日志回调（写入 stderr，切勿写 stdout） */
  log?: (message: string) => void
}

export interface BrowserSessionHub {
  start(overridePort?: number): Promise<{ host: string; port: number }>
  startOnServer(server: HttpServer, boundPort: number): Promise<{ host: string; port: number }>
  close(reason?: string): Promise<void>
  isListening(): boolean
  getListeningEndpoint(): { host: string; port: number } | null
  getHeartbeat(): HeartbeatSnapshot
  getActiveSession(): ConnectedBrowserSession | null
  setClientName(name: string | null): void
  callBrowserRpc(request: JsonRpcRequest, timeoutMs?: number): Promise<JsonRpcResponse>
}

interface PendingRpc {
  resolve: (res: JsonRpcResponse) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

interface ActiveConnection {
  ws: WebSocket
  session: ConnectedBrowserSession
  alive: boolean
  lastPongAt: number | null
  rttMs: number | null
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState !== ws.OPEN) return
  try {
    ws.send(JSON.stringify(payload))
  } catch {
    // ignore send failures on closing socket
  }
}

export function createBrowserSessionHub(options: BrowserSessionHubOptions = {}): BrowserSessionHub {
  const host = options.host ?? DEFAULT_WS_HOST
  const defaultPort = options.port ?? DEFAULT_WS_PORT
  const expectedToken = options.token?.trim() || ''
  const allowOrigins = (options.allowOrigins ?? []).map((o) => o.trim()).filter(Boolean)
  const serverVersion = options.serverVersion ?? '0.2.0'
  const heartbeatMs = options.heartbeatMs ?? 6_000
  const log = options.log ?? (() => undefined)

  let wss: WebSocketServer | null = null
  let boundEndpoint: { host: string; port: number } | null = null
  let active: ActiveConnection | null = null
  let clientName: string | null = null
  let rpcSeq = 0
  const pending = new Map<string, PendingRpc>()
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null

  function rejectAllPending(reason: string): void {
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer)
      entry.reject(new Error(reason))
      pending.delete(id)
    }
  }

  function snapshotSession(): ConnectedBrowserSession | null {
    return active ? { ...active.session } : null
  }

  function emitListAndResourceChanged(): void {
    options.onNotification?.({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })
    options.onNotification?.({
      jsonrpc: '2.0',
      method: 'notifications/resources/updated',
      params: { uri: 'webmcp://page/current' },
    })
  }

  function isOriginAllowed(origin: string): boolean {
    if (!allowOrigins.length) return true
    return allowOrigins.includes(origin)
  }

  function extractTokenFromReq(req: IncomingMessage): string {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      return url.searchParams.get('token')?.trim() ?? ''
    } catch {
      return ''
    }
  }

  function handleConnection(ws: WebSocket, req: IncomingMessage): void {
    // 1. Token 校验（若服务端配置了 --token）
    if (expectedToken) {
      const got = extractTokenFromReq(req)
      if (got !== expectedToken) {
        sendJson(ws, {
          type: 'error',
          message: 'Token 校验失败，请在 Dock 高级设置中填写正确的配对 Token',
          fatal: true,
        })
        ws.close(4003, 'invalid token')
        return
      }
    }

    // 2. Origin 校验（若服务端配置了 --allow-origin）
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
    if (reqOrigin && !isOriginAllowed(reqOrigin)) {
      sendJson(ws, {
        type: 'error',
        message: `来源 ${reqOrigin} 不在 --allow-origin 白名单中`,
        fatal: true,
      })
      ws.close(4003, 'origin not allowed')
      return
    }

    ws.on('message', (raw) => {
      let frame: Record<string, unknown> | null = null
      try {
        frame = JSON.parse(String(raw)) as Record<string, unknown>
      } catch {
        return
      }
      if (!frame || typeof frame !== 'object') return

      switch (frame.type) {
        case 'hello': {
          const origin = typeof frame.origin === 'string' ? frame.origin : reqOrigin || 'unknown'
          if (!isOriginAllowed(origin)) {
            sendJson(ws, {
              type: 'error',
              message: `来源 ${origin} 不在 --allow-origin 白名单中`,
              fatal: true,
            })
            ws.close(4003, 'origin not allowed')
            return
          }

          const sessionId =
            typeof frame.sessionId === 'string' && frame.sessionId
              ? frame.sessionId
              : `tab-${Date.now().toString(36)}`
          const session: ConnectedBrowserSession = {
            sessionId,
            origin,
            url: typeof frame.url === 'string' ? frame.url : '',
            title: typeof frame.title === 'string' ? frame.title : '',
            currentTag: typeof frame.currentTag === 'string' ? frame.currentTag : null,
            manifestIndex: (frame.manifestIndex as ManifestIndex | undefined) ?? null,
            connectedAt: Date.now(),
          }

          // 1 Agent 仅控制 1 Page：如有旧连接则独占切换
          if (active && active.ws !== ws) {
            const prev = active
            active = null
            rejectAllPending('控制权已切换到新连接的浏览器页面')
            if (prev.session.sessionId !== sessionId) {
              sendJson(prev.ws, {
                type: 'kicked',
                reason: `控制权已移交至新页面（${session.title || session.url || session.origin}），本页已自动断开`,
              })
            }
            try {
              prev.ws.close(4001, 'superseded')
            } catch {
              // ignore
            }
          }

          active = { ws, session, alive: true, lastPongAt: Date.now(), rttMs: null }
          sendJson(ws, {
            type: 'welcome',
            serverVersion,
            clientName,
          })
          log(`[ws] connected: ${session.title || session.url || session.origin} (${sessionId})`)
          options.onSessionChange?.(snapshotSession())
          emitListAndResourceChanged()
          break
        }

        case 'state': {
          if (!active || active.ws !== ws) return
          active.alive = true
          if (typeof frame.url === 'string') active.session.url = frame.url
          if (typeof frame.title === 'string') active.session.title = frame.title
          if (typeof frame.currentTag === 'string' || frame.currentTag === null) {
            active.session.currentTag = frame.currentTag as string | null
          }
          options.onSessionChange?.(snapshotSession())
          break
        }

        case 'rpc_response': {
          if (!active || active.ws !== ws) return
          active.alive = true
          const id = typeof frame.id === 'string' ? frame.id : ''
          const entry = pending.get(id)
          if (!entry) return
          clearTimeout(entry.timer)
          pending.delete(id)
          entry.resolve(frame.response as JsonRpcResponse)
          break
        }

        case 'notification': {
          if (!active || active.ws !== ws) return
          active.alive = true
          const notif = frame.notification as McpNotification | undefined
          if (notif && typeof notif.method === 'string') {
            options.onNotification?.(notif)
          }
          break
        }

        case 'ping': {
          if (active && active.ws === ws) {
            active.alive = true
            active.lastPongAt = Date.now()
          }
          sendJson(ws, { type: 'pong', ts: typeof frame.ts === 'number' ? frame.ts : undefined })
          break
        }

        case 'pong': {
          if (active && active.ws === ws) {
            const now = Date.now()
            active.alive = true
            active.lastPongAt = now
            if (typeof frame.ts === 'number') {
              active.rttMs = Math.max(0, now - frame.ts)
            }
          }
          break
        }
      }
    })

    ws.on('close', () => {
      if (active && active.ws === ws) {
        const prevSession = active.session
        active = null
        rejectAllPending('浏览器页面连接已断开')
        log(`[ws] disconnected: ${prevSession.title || prevSession.url || prevSession.origin}`)
        options.onSessionChange?.(null)
        emitListAndResourceChanged()
      }
    })

    ws.on('error', () => {
      // close event handles cleanup
    })
  }

  function attachWssAndHeartbeat(server: WebSocketServer, boundPort: number): { host: string; port: number } {
    wss = server
    boundEndpoint = { host, port: boundPort }
    server.on('connection', handleConnection)
    if (heartbeatMs > 0) {
      heartbeatTimer = setInterval(() => {
        if (!active) return
        if (!active.alive) {
          log('[ws] heartbeat timeout, terminating stale browser connection')
          try {
            active.ws.terminate()
          } catch {
            // ignore
          }
          return
        }
        active.alive = false
        sendJson(active.ws, { type: 'ping', ts: Date.now() })
      }, heartbeatMs)
      heartbeatTimer.unref?.()
    }
    log(`[ws] listening ws://${host}:${boundPort}`)
    return { host, port: boundPort }
  }

  return {
    start(overridePort?: number) {
      if (wss && boundEndpoint) {
        return Promise.resolve({ ...boundEndpoint })
      }
      const targetPort = overridePort !== undefined ? overridePort : defaultPort
      return new Promise((resolve, reject) => {
        const server = new WebSocketServer({ host, port: targetPort })
        wss = server

        const onError = (err: NodeJS.ErrnoException) => {
          server.off('listening', onListening)
          if (wss === server) wss = null
          if (err.code === 'EADDRINUSE') {
            reject(
              new Error(
                `端口 ${host}:${targetPort} 已被另一个正在监听的 Agent 占用（严格 1 Agent 独占 1 页）。请先在另一个会话调用 stop_listening，或指定其他端口重试。`,
              ),
            )
          } else {
            reject(err)
          }
        }

        const onListening = () => {
          server.off('error', onError)
          const addr = server.address()
          const boundPort = typeof addr === 'object' && addr ? addr.port : targetPort
          resolve(attachWssAndHeartbeat(server, boundPort))
        }

        server.once('error', onError)
        server.once('listening', onListening)
      })
    },

    async startOnServer(httpServer: HttpServer, boundPort: number) {
      if (wss && boundEndpoint) {
        return { ...boundEndpoint }
      }
      const server = new WebSocketServer({ server: httpServer })
      return attachWssAndHeartbeat(server, boundPort)
    },

    async close(reason?: string) {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer)
        heartbeatTimer = null
      }
      rejectAllPending(reason || '本地 Agent 已停止监听')
      if (active) {
        const prev = active
        active = null
        sendJson(prev.ws, {
          type: 'kicked',
          reason: reason || '本地 Agent 已结束监听，连接已断开',
        })
        try {
          prev.ws.close(1000, 'stopped listening')
        } catch {
          // ignore
        }
        options.onSessionChange?.(null)
      }
      boundEndpoint = null
      if (wss) {
        const target = wss
        wss = null
        await new Promise<void>((resolve) => target.close(() => resolve()))
        log('[ws] stopped listening')
      }
    },

    isListening() {
      return Boolean(wss && boundEndpoint)
    },

    getListeningEndpoint() {
      return boundEndpoint ? { ...boundEndpoint } : null
    },

    getHeartbeat() {
      if (!active) return { lastPongAt: null, rttMs: null }
      return { lastPongAt: active.lastPongAt, rttMs: active.rttMs }
    },

    getActiveSession() {
      return snapshotSession()
    },

    setClientName(name: string | null) {
      clientName = name
      if (active) {
        sendJson(active.ws, {
          type: 'welcome',
          serverVersion,
          clientName,
        })
      }
    },

    callBrowserRpc(request: JsonRpcRequest, timeoutMs = 30_000): Promise<JsonRpcResponse> {
      if (!wss || !boundEndpoint) {
        return Promise.reject(
          new Error(
            '当前尚未进入监听模式。请先调用 start_listening 开启监听，再提示用户到目标网页右下角 Dock 点击「一键连接本地 Agent」。',
          ),
        )
      }
      if (!active || active.ws.readyState !== active.ws.OPEN) {
        return Promise.reject(
          new Error(
            `已进入监听模式（ws://${boundEndpoint.host}:${boundEndpoint.port}），但尚未有浏览器页面接入。请提示用户在目标网页右下角 Dock 点击「一键连接本地 Agent」后重试。`,
          ),
        )
      }
      const id = `rpc-${++rpcSeq}`
      return new Promise<JsonRpcResponse>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id)
          reject(new Error(`浏览器页面执行超时（>${timeoutMs}ms）：${request.method}`))
        }, timeoutMs)
        pending.set(id, { resolve, reject, timer })
        sendJson(active!.ws, {
          type: 'rpc_request',
          id,
          request,
        })
      })
    },
  }
}
