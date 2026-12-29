#!/usr/bin/env node
// @webassistant/mcp-server CLI 入口：
//   - stdio 对接 Cursor / Claude Desktop / Claude Code / Codex（标准 MCP JSON-RPC 2.0）
//   - 127.0.0.1:19527（可 --port 覆盖）等待用户于浏览器 Dock 点击「连接本地 Agent」
import { createBrowserSessionHub, DEFAULT_WS_HOST, DEFAULT_WS_PORT } from './sessionHub.js'
import { createMcpStdioServer, MCP_SERVER_VERSION } from './mcpStdioServer.js'

interface CliArgs {
  host: string
  port: number
  token: string
  allowOrigins: string[]
  autoListen: boolean
  help: boolean
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    host: process.env.WEBASSISTANT_MCP_HOST || DEFAULT_WS_HOST,
    port: Number(process.env.WEBASSISTANT_MCP_PORT || DEFAULT_WS_PORT),
    token: process.env.WEBASSISTANT_MCP_TOKEN || '',
    allowOrigins: (process.env.WEBASSISTANT_MCP_ALLOW_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    autoListen: false,
    help: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      result.help = true
    } else if (arg === '--auto-listen') {
      result.autoListen = true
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
    }
  }

  if (!Number.isFinite(result.port) || result.port < 0 || result.port > 65535) {
    throw new Error(`无效端口号：${result.port}`)
  }

  return result
}

function printHelp(): void {
  process.stderr.write(
    [
      `@webassistant/mcp-server v${MCP_SERVER_VERSION}`,
      '',
      '用法：npx -y @webassistant/mcp-server [选项]',
      '',
      '选项：',
      `  --port <port>            本地 WebSocket 默认监听端口（默认 ${DEFAULT_WS_PORT}，环境变量 WEBASSISTANT_MCP_PORT）`,
      `  --host <host>            本地监听地址（默认 ${DEFAULT_WS_HOST}）`,
      '  --auto-listen            启动时立即开始监听端口（默认按需监听：由 Agent 调用 start_listening 开启，避免多窗口抢端口）',
      '  --token <secret>         可选配对 Token（启用后浏览器 Dock 需填写同一 Token）',
      '  --allow-origin <origin>  可选允许接入的页面 Origin 白名单（可重复或逗号分隔）',
      '  -h, --help               显示帮助',
      '',
      '说明：',
      '  - 默认按需监听：启动不占端口；Agent 调用 start_listening 后用户再在页面点击连接；',
      '  - 严格 1 Agent 独占控制 1 个已授权浏览器页面，内置双向心跳检测；',
      '  - 仅暴露站点声明的语义业务工具、规则与 MCP Resources，绝不暴露通用 DOM 点击或脚本执行权限。',
      '',
    ].join('\n'),
  )
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  const log = (msg: string) => {
    process.stderr.write(`[webassistant-mcp] ${msg}\n`)
  }

  let stdioServer: ReturnType<typeof createMcpStdioServer> | null = null
  const hub = createBrowserSessionHub({
    host: args.host,
    port: args.port,
    token: args.token || undefined,
    allowOrigins: args.allowOrigins,
    serverVersion: MCP_SERVER_VERSION,
    onNotification: (notif) => stdioServer?.sendNotification(notif),
    log,
  })

  if (args.autoListen) {
    const bound = await hub.start()
    log(`auto-listening ws://${bound.host}:${bound.port}`)
  } else {
    log(`ready (idle, 0 port occupied; call start_listening to bind ws://${args.host}:${args.port})`)
  }

  stdioServer = createMcpStdioServer({ hub, log })
  stdioServer.start()

  const shutdown = async () => {
    stdioServer?.stop()
    await hub.close('本地 MCP 服务进程已退出')
    process.exit(0)
  }

  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
  process.stdin.on('end', () => void shutdown())
}

main().catch((err) => {
  process.stderr.write(`[webassistant-mcp] 启动失败: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
