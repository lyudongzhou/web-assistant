// 本地单例按需守护进程（供 `wa` CLI 使用）：
// - 绑定 127.0.0.1:<port>，同一端口同时承接：
//     1. 浏览器反向 WebSocket 连接（复用 sessionHub，严格 1 Agent 独占 1 Page + 双向心跳）；
//     2. 本地 CLI 控制面 POST /__wa_rpc（拒绝携带 Origin 头的浏览器跨域请求，并校验 0600 文件中的随机 controlSecret）。
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { createBrowserSessionHub, DEFAULT_WS_HOST, DEFAULT_WS_PORT } from './sessionHub.js'
import { createMcpStdioServer, MCP_SERVER_VERSION } from './mcpStdioServer.js'

export interface DaemonStateFile {
  pid: number
  host: string
  port: number
  controlSecret: string
  startedAt: number
}

export interface WaDaemonOptions {
  host?: string
  port?: number
  token?: string
  allowOrigins?: string[]
  heartbeatMs?: number
  stateDir?: string
  log?: (msg: string) => void
}

export interface WaDaemonHandle {
  host: string
  port: number
  controlSecret: string
  stateFilePath: string
  close(): Promise<void>
}

export function getDaemonStateDir(customDir?: string): string {
  return customDir || path.join(os.homedir(), '.webassistant')
}

export function getDaemonStatePath(port: number, customDir?: string): string {
  return path.join(getDaemonStateDir(customDir), `daemon-${port}.json`)
}

export function readDaemonState(port: number, customDir?: string): DaemonStateFile | null {
  const filePath = getDaemonStatePath(port, customDir)
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    const parsed = JSON.parse(raw) as DaemonStateFile
    if (parsed && typeof parsed.port === 'number' && typeof parsed.controlSecret === 'string') {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function removeDaemonState(port: number, customDir?: string): void {
  const filePath = getDaemonStatePath(port, customDir)
  try {
    fs.unlinkSync(filePath)
  } catch {
    // ignore missing file
  }
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > 2 * 1024 * 1024) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

export async function startWaDaemon(options: WaDaemonOptions = {}): Promise<WaDaemonHandle> {
  const host = options.host ?? DEFAULT_WS_HOST
  const port = options.port ?? DEFAULT_WS_PORT
  const controlSecret = crypto.randomBytes(24).toString('hex')
  const log = options.log ?? (() => undefined)

  let closing = false
  let boundPort = port
  let stateFilePath = ''

  const hub = createBrowserSessionHub({
    host,
    port,
    token: options.token,
    allowOrigins: options.allowOrigins,
    serverVersion: MCP_SERVER_VERSION,
    heartbeatMs: options.heartbeatMs,
    log,
  })
  hub.setClientName('wa-cli')

  const mcpServer = createMcpStdioServer({ hub, log })

  let closeDaemon!: () => Promise<void>

  const httpServer = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')

    // 禁止任何来自浏览器的请求访问本地控制接口
    if (req.headers.origin) {
      res.statusCode = 403
      res.end(JSON.stringify({ ok: false, error: 'Browser origin is forbidden on control endpoint' }))
      return
    }

    if (req.method === 'GET' && req.url === '/__wa_health') {
      res.statusCode = 200
      res.end(
        JSON.stringify({
          ok: true,
          version: MCP_SERVER_VERSION,
          listening: hub.isListening(),
          connected: Boolean(hub.getActiveSession()),
          pid: process.pid,
        }),
      )
      return
    }

    if (req.method !== 'POST' || req.url !== '/__wa_rpc') {
      res.statusCode = 404
      res.end(JSON.stringify({ ok: false, error: 'Not found' }))
      return
    }

    const gotSecret = String(req.headers['x-wa-control-secret'] || '')
    if (!gotSecret || gotSecret !== controlSecret) {
      res.statusCode = 401
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized control request' }))
      return
    }

    try {
      const body = (await readJsonBody(req)) as {
        tool?: string
        arguments?: Record<string, unknown>
        shutdown?: boolean
      }
      if (body.shutdown) {
        res.statusCode = 200
        res.end(
          JSON.stringify({
            ok: true,
            result: {
              listening: false,
              message: '已停止本地监听守护进程并释放端口',
            },
          }),
        )
        setTimeout(() => void closeDaemon(), 30)
        return
      }

      const toolName = typeof body.tool === 'string' ? body.tool : ''
      if (!toolName) {
        res.statusCode = 400
        res.end(JSON.stringify({ ok: false, error: 'Missing tool name' }))
        return
      }

      const rpcResp = await mcpServer.handleRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: body.arguments ?? {},
        },
      })
      res.statusCode = 200
      res.end(JSON.stringify({ ok: true, rpc: rpcResp }))
    } catch (err) {
      res.statusCode = 500
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }))
    }
  })

  // 启动 HTTP Server 并把同一个底层 server 交给 sessionHub 承接 WebSocket upgrade
  await new Promise<void>((resolve, reject) => {
    const onError = (err: NodeJS.ErrnoException) => {
      httpServer.off('listening', onListening)
      if (err.code === 'EADDRINUSE') {
        reject(
          new Error(
            `端口 ${host}:${port} 已被占用（可能已有另一个监听进程正在运行）。请先执行 wa stop 或用 --port 指定其他端口。`,
          ),
        )
      } else {
        reject(err)
      }
    }
    const onListening = () => {
      httpServer.off('error', onError)
      const addr = httpServer.address()
      if (typeof addr === 'object' && addr) boundPort = addr.port
      resolve()
    }
    httpServer.once('error', onError)
    httpServer.once('listening', onListening)
    httpServer.listen(port, host)
  })

  await hub.startOnServer(httpServer, boundPort)

  const stateDir = getDaemonStateDir(options.stateDir)
  fs.mkdirSync(stateDir, { recursive: true })
  stateFilePath = getDaemonStatePath(boundPort, options.stateDir)
  const stateData: DaemonStateFile = {
    pid: process.pid,
    host,
    port: boundPort,
    controlSecret,
    startedAt: Date.now(),
  }
  fs.writeFileSync(stateFilePath, JSON.stringify(stateData, null, 2), { mode: 0o600 })

  closeDaemon = async () => {
    if (closing) return
    closing = true
    removeDaemonState(boundPort, options.stateDir)
    await hub.close('本地 wa 监听进程已停止')
    await new Promise<void>((resolve) => httpServer.close(() => resolve()))
  }

  return {
    host,
    port: boundPort,
    controlSecret,
    stateFilePath,
    close: closeDaemon,
  }
}
