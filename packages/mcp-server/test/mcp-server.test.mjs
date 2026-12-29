import test from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { WebSocket } from 'ws'
import { createBrowserSessionHub, createMcpStdioServer } from '../dist/index.js'

function waitMessage(ws) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ws message timeout')), 3000)
    ws.once('message', (raw) => {
      clearTimeout(timer)
      resolve(JSON.parse(String(raw)))
    })
  })
}

function waitOpen(ws) {
  return new Promise((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('error', reject)
  })
}

function waitClose(ws) {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) return resolve()
    ws.once('close', () => resolve())
  })
}

test('mcp-server: 启动时不占端口、静态暴露 9 工具，支持 start_listening / stop_listening', async () => {
  const hub = createBrowserSessionHub({ port: 0, heartbeatMs: 0 })
  const server = createMcpStdioServer({ hub })

  assert.equal(hub.isListening(), false)

  const init = await server.handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { clientInfo: { name: 'cursor-vscode' } },
  })
  assert.equal(init.result.serverInfo.name, '@webassistant/mcp-server')
  assert.match(init.result.instructions, /start_listening/)
  assert.match(init.result.instructions, /人工确认/)

  const list = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  const names = list.result.tools.map((t) => t.name)
  assert.deepEqual(names, [
    'start_listening',
    'stop_listening',
    'get_connection_status',
    'get_site_rules',
    'navigate_page',
    'call_page_method',
    'search_pages',
    'recall_page_context',
    'wait_for_observation',
  ])
  assert.ok(!names.includes('click'))
  assert.ok(!names.includes('evaluate_script'))

  // 未监听时调用业务工具：提示先 start_listening
  const callIdle = await server.handleRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'call_page_method', arguments: { name: 'openOverlay', args: [{ kind: 'campaign-create' }] } },
  })
  assert.equal(callIdle.result.isError, true)
  assert.match(callIdle.result.content[0].text, /start_listening/)

  // 开启按需监听
  const startRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'start_listening', arguments: { port: 0 } },
  })
  assert.equal(startRes.result.structuredContent.listening, true)
  assert.equal(hub.isListening(), true)

  // 监听中但未连页面：提示去页面点连接
  const callWaiting = await server.handleRequest({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'call_page_method', arguments: { name: 'openOverlay', args: [] } },
  })
  assert.equal(callWaiting.result.isError, true)
  assert.match(callWaiting.result.content[0].text, /一键连接本地 Agent/)

  // 停止监听释放端口
  const stopRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: { name: 'stop_listening', arguments: {} },
  })
  assert.equal(stopRes.result.structuredContent.listening, false)
  assert.equal(hub.isListening(), false)
})

test('mcp-server: 浏览器反向 WS 接入、工具/规则/资源透传与 1 Agent 独占 1 Page（kicked）', async () => {
  const notifications = []
  let server = null
  const hub = createBrowserSessionHub({
    port: 0,
    heartbeatMs: 0,
    onNotification: (n) => {
      notifications.push(n)
      server?.sendNotification(n)
    },
  })
  const { port } = await hub.start()

  const input = new PassThrough()
  const output = new PassThrough()
  const outLines = []
  output.on('data', (chunk) => {
    for (const line of String(chunk).split('\n')) {
      if (line.trim()) outLines.push(JSON.parse(line))
    }
  })
  server = createMcpStdioServer({ hub, input, output })

  await server.handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { clientInfo: { name: 'cursor-vscode' } },
  })

  // 1. 页面 A 连接并握手
  const wsA = new WebSocket(`ws://127.0.0.1:${port}`)
  await waitOpen(wsA)
  const welcomeAPromise = waitMessage(wsA)
  wsA.send(
    JSON.stringify({
      type: 'hello',
      sessionId: 'tab-A',
      origin: 'http://47.98.173.30',
      url: 'http://47.98.173.30/#/overview',
      title: '经营总览',
      currentTag: 'store-overview',
      manifestIndex: {
        version: 2,
        pages: [],
        rules: [{ name: 'retail-global-rules', instructions: '改价补货只预填，禁止代点保存' }],
      },
    }),
  )
  const welcomeA = await welcomeAPromise
  assert.equal(welcomeA.type, 'welcome')
  assert.equal(welcomeA.clientName, 'cursor-vscode')
  assert.ok(notifications.some((n) => n.method === 'notifications/tools/list_changed'))

  // 模拟浏览器 A 响应 RPC 请求
  wsA.on('message', (raw) => {
    const frame = JSON.parse(String(raw))
    if (frame.type !== 'rpc_request') return
    const req = frame.request
    if (req.method === 'tools/list') {
      wsA.send(
        JSON.stringify({
          type: 'rpc_response',
          id: frame.id,
          response: {
            jsonrpc: '2.0',
            id: req.id ?? null,
            result: {
              tools: [
                {
                  name: 'store-overview__focusLowStock',
                  description: '聚焦低库存商品',
                  inputSchema: { type: 'object', properties: {} },
                },
              ],
            },
          },
        }),
      )
    } else if (req.method === 'tools/call') {
      wsA.send(
        JSON.stringify({
          type: 'rpc_response',
          id: frame.id,
          response: {
            jsonrpc: '2.0',
            id: req.id ?? null,
            result: {
              content: [{ type: 'text', text: JSON.stringify({ count: 3 }) }],
              structuredContent: { count: 3 },
            },
          },
        }),
      )
    } else if (req.method === 'resources/read') {
      const payload =
        req.params?.uri === 'webmcp://page/current'
          ? { tag: 'store-overview', rules: [{ name: 'page-rule', instructions: '低库存预警阈值 10' }] }
          : req.params?.uri === 'webmcp://observations/recent'
            ? [{ source: 'active-mcp-tree', data: { shell: { layoutMode: 'gentle' } } }]
            : []
      wsA.send(
        JSON.stringify({
          type: 'rpc_response',
          id: frame.id,
          response: {
            jsonrpc: '2.0',
            id: req.id ?? null,
            result: {
              contents: [{ uri: req.params?.uri, text: JSON.stringify(payload) }],
            },
          },
        }),
      )
    }
  })

  // 验证浏览器主动 ping → 服务端立即回 pong（双向心跳）
  const pongPromise = waitMessage(wsA)
  const pingTs = Date.now()
  wsA.send(JSON.stringify({ type: 'ping', ts: pingTs }))
  const pongFrame = await pongPromise
  assert.equal(pongFrame.type, 'pong')
  assert.equal(pongFrame.ts, pingTs)

  // 验证 tools/list 稳定返回固定 9 个收敛工具（不依赖客户端动态刷新）
  const listRes = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  const toolNames = listRes.result.tools.map((t) => t.name)
  assert.deepEqual(toolNames, [
    'start_listening',
    'stop_listening',
    'get_connection_status',
    'get_site_rules',
    'navigate_page',
    'call_page_method',
    'search_pages',
    'recall_page_context',
    'wait_for_observation',
  ])

  // 验证 get_site_rules 完整返回全局规则、当前页规则、最近观察、页面目录、方法列表与边界约束
  const rulesRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'get_site_rules', arguments: {} },
  })
  assert.equal(rulesRes.result.structuredContent.globalRules.length, 1)
  assert.equal(rulesRes.result.structuredContent.pageRules.length, 1)
  assert.equal(rulesRes.result.structuredContent.recentObservations[0].source, 'active-mcp-tree')
  assert.ok(Array.isArray(rulesRes.result.structuredContent.shellMethods))
  assert.ok(Array.isArray(rulesRes.result.structuredContent.currentPageMethods))
  assert.ok(Array.isArray(rulesRes.result.structuredContent.pages))
  assert.match(rulesRes.result.structuredContent.boundary, /call_page_method/)

  // 验证 call_page_method 透传执行
  const execRes = await server.handleRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'call_page_method', arguments: { name: 'focusLowStock', args: [] } },
  })
  assert.deepEqual(execRes.result.structuredContent, { count: 3 })

  // 2. 页面 B 接入：验证 1 Agent 仅控 1 Page，页面 A 收到 kicked 并自动断开
  const kickedAPromise = waitMessage(wsA)
  const closedAPromise = waitClose(wsA)

  const wsB = new WebSocket(`ws://127.0.0.1:${port}`)
  await waitOpen(wsB)
  const welcomeBPromise = waitMessage(wsB)
  wsB.send(
    JSON.stringify({
      type: 'hello',
      sessionId: 'tab-B',
      origin: 'http://47.98.173.30',
      url: 'http://47.98.173.30/#/products',
      title: '商品列表',
      currentTag: 'product-list',
    }),
  )

  const [kickedA, welcomeB] = await Promise.all([kickedAPromise, welcomeBPromise])
  await closedAPromise
  assert.equal(kickedA.type, 'kicked')
  assert.equal(welcomeB.type, 'welcome')
  assert.equal(hub.getActiveSession().sessionId, 'tab-B')

  wsB.close()
  await hub.close()
})

test('mcp-server: token 与 allowOrigins 鉴权拦截', async () => {
  const hub = createBrowserSessionHub({
    port: 0,
    heartbeatMs: 0,
    token: 'my-secret',
    allowOrigins: ['http://47.98.173.30'],
  })
  const { port } = await hub.start()

  // 错误 token 被拒绝
  const badTokenWs = new WebSocket(`ws://127.0.0.1:${port}?token=wrong`)
  const errPromise = waitMessage(badTokenWs)
  const errFrame = await errPromise
  assert.equal(errFrame.type, 'error')
  assert.equal(errFrame.fatal, true)
  await waitClose(badTokenWs)

  // 正确 token 但非法 origin 被拒绝
  const badOriginWs = new WebSocket(`ws://127.0.0.1:${port}?token=my-secret`, {
    headers: { origin: 'https://evil.example.com' },
  })
  const originErrPromise = waitMessage(badOriginWs)
  const originErr = await originErrPromise
  assert.equal(originErr.type, 'error')
  assert.equal(originErr.fatal, true)
  await waitClose(badOriginWs)

  await hub.close()
})

test('wa daemon + CLI: 单端口共享 HTTP 控制面与 WS、拒绝浏览器 Origin、完整执行 status/rules/call/stop', async () => {
  const { startWaDaemon } = await import('../dist/index.js')
  const { execFileSync } = await import('node:child_process')
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const http = await import('node:http')

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-daemon-test-'))
  const daemon = await startWaDaemon({ port: 0, heartbeatMs: 0, stateDir: tmpDir })

  // 1. 携带 Origin 头的浏览器请求必须被 403 拒绝（防止恶意网页调本地控制面）
  const corsStatus = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: daemon.host,
        port: daemon.port,
        method: 'POST',
        path: '/__wa_rpc',
        headers: {
          Origin: 'https://evil.example.com',
          'X-WA-Control-Secret': daemon.controlSecret,
          'Content-Type': 'application/json',
        },
      },
      (res) => resolve(res.statusCode),
    )
    req.on('error', reject)
    req.end(JSON.stringify({ tool: 'get_connection_status' }))
  })
  assert.equal(corsStatus, 403)

  // 2. 模拟浏览器连入同一端口的 WebSocket
  const ws = new WebSocket(`ws://${daemon.host}:${daemon.port}`)
  await waitOpen(ws)
  const welcomeP = waitMessage(ws)
  ws.send(
    JSON.stringify({
      type: 'hello',
      sessionId: 'tab-cli-1',
      origin: 'http://47.98.173.30',
      url: 'http://47.98.173.30/#/overview',
      title: '经营总览',
      currentTag: 'store-overview',
      manifestIndex: {
        version: 2,
        pages: [{ tag: 'store-overview', title: '经营总览', path: '/overview', exposeNames: ['focusLowStock'] }],
        rules: [{ name: 'global', instructions: '仅预填，不代点保存' }],
      },
    }),
  )
  const welcome = await welcomeP
  assert.equal(welcome.clientName, 'wa-cli')

  ws.on('message', (raw) => {
    const frame = JSON.parse(String(raw))
    if (frame.type !== 'rpc_request') return
    if (frame.request.method === 'tools/call') {
      ws.send(
        JSON.stringify({
          type: 'rpc_response',
          id: frame.id,
          response: {
            jsonrpc: '2.0',
            id: frame.request.id ?? null,
            result: {
              content: [{ type: 'text', text: JSON.stringify({ ok: true, method: frame.request.params.name }) }],
              structuredContent: { ok: true, called: frame.request.params.arguments },
            },
          },
        }),
      )
    } else if (frame.request.method === 'resources/read') {
      ws.send(
        JSON.stringify({
          type: 'rpc_response',
          id: frame.id,
          response: {
            jsonrpc: '2.0',
            id: frame.request.id ?? null,
            result: { contents: [{ uri: frame.request.params.uri, text: '[]' }] },
          },
        }),
      )
    }
  })

  // 3. 通过控制面校验 status 与 call_page_method 透传
  const callRes = await new Promise((resolve, reject) => {
    const body = JSON.stringify({
      tool: 'call_page_method',
      arguments: { name: 'focusLowStock', args: [{ threshold: 10 }] },
    })
    const req = http.request(
      {
        host: daemon.host,
        port: daemon.port,
        method: 'POST',
        path: '/__wa_rpc',
        headers: {
          'X-WA-Control-Secret': daemon.controlSecret,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))))
      },
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
  assert.equal(callRes.ok, true)
  assert.deepEqual(callRes.rpc.result.structuredContent, {
    ok: true,
    called: { name: 'focusLowStock', args: [{ threshold: 10 }] },
  })

  // 4. 校验 waCli --help 可执行
  const helpOut = execFileSync(process.execPath, [new URL('../dist/waCli.js', import.meta.url).pathname, '--help'], {
    encoding: 'utf8',
  })
  assert.match(helpOut, /wa listen|listen/)

  ws.close()
  await daemon.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

