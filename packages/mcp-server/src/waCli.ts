#!/usr/bin/env node
// WebAssistant 收敛版独立 CLI（`wa`）：
//   适合具备终端执行能力的 Agent（Cursor / Claude Code / Codex / Antigravity）配合 SKILL.md 直接调用，
//   彻底绕开 MCP 动态工具刷新与多窗口端口抢占问题，权限 100% 收敛（零 DOM 点击/脚本执行权限）。
//
// 用法：
//   wa listen [--port 19527] [--token <secret>] [--allow-origin <origin>] [--foreground]
//   wa status [--port 19527]
//   wa rules  [--port 19527]
//   wa nav <tag> [paramsJson] [--port 19527]
//   wa call <methodName> [argsJson] [--page <tag>] [--port 19527]
//   wa search <query> [--limit 8] [--port 19527]
//   wa recall <tag> [--port 19527]
//   wa wait [matchJson] [--timeout 8000] [--port 19527]
//   wa stop   [--port 19527]
import http from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { DEFAULT_WS_HOST, DEFAULT_WS_PORT } from './sessionHub.js'
import { MCP_SERVER_VERSION } from './mcpStdioServer.js'
import {
  readDaemonState,
  removeDaemonState,
  startWaDaemon,
  type DaemonStateFile,
} from './daemon.js'

interface ParsedCli {
  command: string
  positionals: string[]
  host: string
  port: number
  token: string
  allowOrigins: string[]
  page?: string
  limit?: number
  timeoutMs?: number
  foreground: boolean
  internalDaemon: boolean
  help: boolean
}

function parseCli(argv: string[]): ParsedCli {
  const result: ParsedCli = {
    command: '',
    positionals: [],
    host: process.env.WEBASSISTANT_MCP_HOST || DEFAULT_WS_HOST,
    port: Number(process.env.WEBASSISTANT_MCP_PORT || DEFAULT_WS_PORT),
    token: process.env.WEBASSISTANT_MCP_TOKEN || '',
    allowOrigins: (process.env.WEBASSISTANT_MCP_ALLOW_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    foreground: false,
    internalDaemon: false,
    help: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      result.help = true
    } else if (arg === '--foreground' || arg === '-f') {
      result.foreground = true
    } else if (arg === '--__daemon') {
      result.internalDaemon = true
    } else if (arg === '--port' && argv[i + 1]) {
      result.port = Number(argv[++i])
    } else if (arg.startsWith('--port=')) {
      result.port = Number(arg.slice('--port='.length))
    } else if (arg === '--host' && argv[i + 1]) {
      result.host = argv[++i]
    } else if (arg.startsWith('--host=')) {
      result.host = arg.slice('--host='.length)
    } else if (arg === '--token' && argv[i + 1]) {
      result.token = argv[++i]
    } else if (arg.startsWith('--token=')) {
      result.token = arg.slice('--token='.length)
    } else if (arg === '--allow-origin' && argv[i + 1]) {
      result.allowOrigins.push(
        ...argv[++i]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
    } else if (arg.startsWith('--allow-origin=')) {
      result.allowOrigins.push(
        ...arg
          .slice('--allow-origin='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
    } else if (arg === '--page' && argv[i + 1]) {
      result.page = argv[++i]
    } else if (arg.startsWith('--page=')) {
      result.page = arg.slice('--page='.length)
    } else if (arg === '--limit' && argv[i + 1]) {
      result.limit = Number(argv[++i])
    } else if (arg.startsWith('--limit=')) {
      result.limit = Number(arg.slice('--limit='.length))
    } else if ((arg === '--timeout' || arg === '--timeout-ms') && argv[i + 1]) {
      result.timeoutMs = Number(argv[++i])
    } else if (arg.startsWith('--timeout=')) {
      result.timeoutMs = Number(arg.slice('--timeout='.length))
    } else if (!arg.startsWith('-')) {
      if (!result.command) result.command = arg
      else result.positionals.push(arg)
    }
  }

  return result
}

function printHelp(): void {
  process.stdout.write(
    [
      `wa (@webassistant/mcp-server CLI v${MCP_SERVER_VERSION})`,
      '',
      '用法：wa <子命令> [参数] [选项]',
      '',
      '子命令：',
      '  listen                   进入按需监听模式（后台拉起单例守护进程等待页面点击连接）',
      '  status                   查看监听状态、已连接页面与双向心跳延迟（RTT）',
      '  rules                    一次获取站点全局规则、当前页规则、观察快照、页面目录与方法签名',
      '  nav <tag> [paramsJson]   跳转到站点 manifest 声明的合法业务页面',
      '  call <name> [argsJson]   调用全局 Shell 或当前页暴露的语义方法（支持对象或数组入参）',
      '  search <query>           按关键词搜索站点可用业务页面',
      '  recall <tag>             按需召回指定页面的方法签名与专属规则（不跳转）',
      '  wait [matchJson]         等待页面数据上报（page.data）或事件（page.emit）',
      '  stop                     停止监听、断开受控页面并立即释放本地端口',
      '',
      '通用选项：',
      `  --port <port>            本地监听端口（默认 ${DEFAULT_WS_PORT}，环境变量 WEBASSISTANT_MCP_PORT）`,
      `  --host <host>            本地监听地址（默认 ${DEFAULT_WS_HOST}）`,
      '  --token <secret>         可选配对 Token（listen 时生效）',
      '  --allow-origin <origin>  可选 Origin 白名单（listen 时生效）',
      '  --foreground, -f         仅 listen：前台运行（默认后台守护进程运行）',
      '  -h, --help               显示帮助',
      '',
    ].join('\n'),
  )
}

function httpRequestJson(
  host: string,
  port: number,
  method: 'GET' | 'POST',
  urlPath: string,
  headers: Record<string, string> = {},
  body?: unknown,
): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : undefined
    const req = http.request(
      {
        host,
        port,
        method,
        path: urlPath,
        timeout: 35_000,
        headers: {
          ...headers,
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          try {
            resolve({ status: res.statusCode ?? 0, data: text ? JSON.parse(text) : null })
          } catch {
            resolve({ status: res.statusCode ?? 0, data: text })
          }
        })
      },
    )
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy(new Error('请求本地守护进程超时'))
    })
    if (payload) req.write(payload)
    req.end()
  })
}

async function checkDaemonAlive(state: DaemonStateFile): Promise<boolean> {
  try {
    const res = await httpRequestJson(state.host, state.port, 'GET', '/__wa_health')
    return res.status === 200
  } catch {
    return false
  }
}

async function callDaemonRpc(
  port: number,
  body: { tool?: string; arguments?: Record<string, unknown>; shutdown?: boolean },
): Promise<unknown> {
  const state = readDaemonState(port)
  if (!state || !(await checkDaemonAlive(state))) {
    if (state) removeDaemonState(port)
    throw new Error(
      `当前未处于监听模式（端口 ${port} 无活跃守护进程）。请先执行 \`wa listen\` 开启监听，再提示用户到目标页面右下角 Dock 点击「一键连接本地 Agent」。`,
    )
  }
  const res = await httpRequestJson(
    state.host,
    state.port,
    'POST',
    '/__wa_rpc',
    { 'X-WA-Control-Secret': state.controlSecret },
    body,
  )
  if (res.status !== 200) {
    const msg =
      res.data && typeof res.data === 'object' && 'error' in res.data
        ? String((res.data as { error: unknown }).error)
        : `HTTP ${res.status}`
    throw new Error(msg)
  }
  return res.data
}

function parseJsonArg(raw: string | undefined, label: string): unknown {
  if (raw === undefined || raw.trim() === '') return undefined
  try {
    return JSON.parse(raw)
  } catch (err) {
    throw new Error(`参数 ${label} 不是合法 JSON：${err instanceof Error ? err.message : String(err)}`)
  }
}

function printToolRpcResult(envelope: unknown): number {
  const env = envelope as {
    ok?: boolean
    result?: unknown
    rpc?: {
      error?: { message?: string }
      result?: { isError?: boolean; structuredContent?: unknown; content?: Array<{ text?: string }> }
    }
  }
  if (env.result !== undefined) {
    process.stdout.write(`${JSON.stringify(env.result, null, 2)}\n`)
    return 0
  }
  const rpc = env.rpc
  if (!rpc) {
    process.stdout.write(`${JSON.stringify(envelope, null, 2)}\n`)
    return 0
  }
  if (rpc.error) {
    process.stderr.write(`${rpc.error.message || JSON.stringify(rpc.error)}\n`)
    return 1
  }
  const res = rpc.result
  if (res?.structuredContent !== undefined) {
    process.stdout.write(`${JSON.stringify(res.structuredContent, null, 2)}\n`)
  } else if (res?.content?.[0]?.text) {
    process.stdout.write(`${res.content[0].text}\n`)
  } else {
    process.stdout.write(`${JSON.stringify(res ?? {}, null, 2)}\n`)
  }
  return res?.isError ? 1 : 0
}

async function runInternalDaemon(parsed: ParsedCli): Promise<void> {
  const handle = await startWaDaemon({
    host: parsed.host,
    port: parsed.port,
    token: parsed.token || undefined,
    allowOrigins: parsed.allowOrigins,
    log: (msg) => {
      if (parsed.foreground) {
        process.stderr.write(`[wa-daemon] ${msg}\n`)
      }
    },
  })

  if (parsed.foreground) {
    process.stdout.write(
      `${JSON.stringify(
        {
          listening: true,
          endpoint: `ws://${handle.host}:${handle.port}`,
          pid: process.pid,
          nextStep:
            '已进入前台监听模式，请在目标业务页面右下角 Dock 点击「本地 Agent」→「一键连接本地 Agent」。按 Ctrl+C 结束监听。',
        },
        null,
        2,
      )}\n`,
    )
  }

  const shutdown = async () => {
    await handle.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

async function runListen(parsed: ParsedCli): Promise<number> {
  const existing = readDaemonState(parsed.port)
  if (existing && (await checkDaemonAlive(existing))) {
    const statusEnv = await callDaemonRpc(parsed.port, { tool: 'get_connection_status', arguments: {} })
    const rpcRes = (statusEnv as { rpc?: { result?: { structuredContent?: Record<string, unknown> } } }).rpc
      ?.result?.structuredContent
    process.stdout.write(
      `${JSON.stringify(
        {
          listening: true,
          alreadyListening: true,
          endpoint: `ws://${existing.host}:${existing.port}`,
          pid: existing.pid,
          connected: Boolean(rpcRes?.connected),
          session: rpcRes?.session ?? null,
          nextStep: rpcRes?.connected
            ? '已有浏览器页面接入，可直接执行 `wa rules` 查看规则并执行业务操作。'
            : `已处于监听模式（ws://${existing.host}:${existing.port}），请提示用户在目标业务页面右下角 Dock 点击「本地 Agent」→「一键连接本地 Agent」。`,
        },
        null,
        2,
      )}\n`,
    )
    return 0
  }
  if (existing) removeDaemonState(parsed.port)

  if (parsed.foreground) {
    await runInternalDaemon(parsed)
    return 0
  }

  const selfPath = fileURLToPath(import.meta.url)
  const daemonArgs = [selfPath, '--__daemon', `--host=${parsed.host}`, `--port=${parsed.port}`]
  if (parsed.token) daemonArgs.push(`--token=${parsed.token}`)
  for (const origin of parsed.allowOrigins) daemonArgs.push(`--allow-origin=${origin}`)

  const child = spawn(process.execPath, daemonArgs, {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()

  // 等待后台守护进程完成端口绑定与 state 文件落盘（最多 4 秒）
  const deadline = Date.now() + 4000
  while (Date.now() < deadline) {
    const state = readDaemonState(parsed.port)
    if (state && (await checkDaemonAlive(state))) {
      process.stdout.write(
        `${JSON.stringify(
          {
            listening: true,
            alreadyListening: false,
            endpoint: `ws://${state.host}:${state.port}`,
            pid: state.pid,
            connected: false,
            nextStep: `已进入监听模式（ws://${state.host}:${state.port}），请提示用户在目标业务页面右下角 Dock 点击「本地 Agent」→「一键连接本地 Agent」。`,
          },
          null,
          2,
        )}\n`,
      )
      return 0
    }
    await new Promise((r) => setTimeout(r, 80))
  }

  throw new Error(
    `后台监听进程启动超时（端口 ${parsed.host}:${parsed.port} 可能已被其他进程占用）。可用 \`wa listen --foreground\` 查看详细报错。`,
  )
}

async function main(): Promise<void> {
  const parsed = parseCli(process.argv.slice(2))

  if (parsed.internalDaemon) {
    await runInternalDaemon(parsed)
    return
  }

  if (parsed.help || !parsed.command) {
    printHelp()
    return
  }

  switch (parsed.command) {
    case 'listen': {
      process.exitCode = await runListen(parsed)
      return
    }
    case 'stop': {
      const env = await callDaemonRpc(parsed.port, { shutdown: true })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'status': {
      const state = readDaemonState(parsed.port)
      if (!state || !(await checkDaemonAlive(state))) {
        if (state) removeDaemonState(parsed.port)
        process.stdout.write(
          `${JSON.stringify(
            {
              listening: false,
              connected: false,
              message: `当前未处于监听模式（端口 ${parsed.port} 空闲）。请先执行 \`wa listen\` 开启监听。`,
            },
            null,
            2,
          )}\n`,
        )
        return
      }
      const env = await callDaemonRpc(parsed.port, { tool: 'get_connection_status', arguments: {} })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'rules': {
      const env = await callDaemonRpc(parsed.port, { tool: 'get_site_rules', arguments: {} })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'nav':
    case 'navigate': {
      const tag = parsed.positionals[0]
      if (!tag) throw new Error('用法：wa nav <tag> [paramsJson]')
      const params = parseJsonArg(parsed.positionals[1], 'paramsJson')
      const env = await callDaemonRpc(parsed.port, {
        tool: 'navigate_page',
        arguments: {
          tag,
          ...(params && typeof params === 'object' ? { params } : {}),
        },
      })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'call': {
      const name = parsed.positionals[0]
      if (!name) throw new Error('用法：wa call <methodName> [argsJson] [--page <tag>]')
      const rawArgs = parseJsonArg(parsed.positionals[1], 'argsJson')
      const args =
        rawArgs === undefined ? [] : Array.isArray(rawArgs) ? rawArgs : [rawArgs]
      const env = await callDaemonRpc(parsed.port, {
        tool: 'call_page_method',
        arguments: {
          name,
          args,
          ...(parsed.page ? { page: parsed.page } : {}),
          ...(parsed.timeoutMs ? { timeoutMs: parsed.timeoutMs } : {}),
        },
      })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'search': {
      const query = parsed.positionals.join(' ').trim()
      if (!query) throw new Error('用法：wa search <query> [--limit 8]')
      const env = await callDaemonRpc(parsed.port, {
        tool: 'search_pages',
        arguments: {
          query,
          ...(parsed.limit ? { limit: parsed.limit } : {}),
        },
      })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'recall': {
      const tag = parsed.positionals[0]
      if (!tag) throw new Error('用法：wa recall <tag>')
      const env = await callDaemonRpc(parsed.port, {
        tool: 'recall_page_context',
        arguments: { tag },
      })
      process.exitCode = printToolRpcResult(env)
      return
    }
    case 'wait': {
      const match = parseJsonArg(parsed.positionals[0], 'matchJson')
      const env = await callDaemonRpc(parsed.port, {
        tool: 'wait_for_observation',
        arguments: {
          ...(parsed.page ? { page: parsed.page } : {}),
          ...(match && typeof match === 'object' ? { match } : {}),
          ...(parsed.timeoutMs ? { timeoutMs: parsed.timeoutMs } : {}),
        },
      })
      process.exitCode = printToolRpcResult(env)
      return
    }
    default:
      throw new Error(`未知子命令：${parsed.command}。运行 \`wa --help\` 查看全部命令。`)
  }
}

main().catch((err) => {
  process.stderr.write(`[wa] ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
