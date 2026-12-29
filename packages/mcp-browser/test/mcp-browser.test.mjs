import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  WINDOW_BRIDGE_CHANNEL,
  attachWebMcpAdapter,
  attachWindowBridge,
  createBrowserMcp,
  createManifestStore,
  createObservationBuffer,
} from '../dist/index.js'

function createMockRuntime(manifest, options = {}) {
  const listeners = new Map()
  let current = options.initialCurrent ?? null
  const exposedByTag = new Map(Object.entries(options.exposed ?? {}))

  function emit(event, payload) {
    for (const fn of listeners.get(event) ?? []) fn(payload)
  }

  return {
    get manifest() {
      return manifest
    },
    get routes() {
      return manifest.pages.map((p) => ({
        tag: p.tag,
        name: p.name,
        path: p.path,
        title: p.title,
      }))
    },
    get current() {
      return current
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(listener)
      return () => listeners.get(event)?.delete(listener)
    },
    getPageExposed(tag) {
      const target = tag ?? current?.route?.tag
      return target ? (exposedByTag.get(target) ?? null) : null
    },
    setPageExposed(tag, methods) {
      exposedByTag.set(tag, methods)
      emit('page-exposed-changed', {
        tag,
        keys: Object.keys(methods).filter((k) => typeof methods[k] === 'function'),
      })
    },
    emitEvent(event, payload) {
      emit(event, payload)
    },
    async navigate(target) {
      const page = manifest.pages.find((p) => p.tag === target.tag)
      if (!page) {
        return { ok: false, reason: 'not-found', detail: `unknown tag ${target.tag}` }
      }
      current = {
        route: { tag: page.tag, name: page.name, path: page.path, title: page.title },
        location: {
          path: page.path,
          params: target.params ?? {},
          query: {},
        },
      }
      emit('navigate', { location: current.location, route: current.route, source: target.source ?? 'agent', canGoBack: false })
      if (options.onNavigate) options.onNavigate(target, { emit, setPageExposed: (t, m) => {
        exposedByTag.set(t, m)
        emit('page-exposed-changed', {
          tag: t,
          keys: Object.keys(m).filter((k) => typeof m[k] === 'function'),
        })
      } })
      return { ok: true }
    },
  }
}

const SAMPLE_MANIFEST = {
  version: 2,
  containers: {},
  rules: [{ name: 'global-rule', instructions: '所有金额单位为元。' }],
  shell: {
    exposes: [
      {
        name: 'openSearch',
        signature: '(keyword: string) => void',
        description: '打开全局搜索',
        paramNames: ['keyword'],
      },
    ],
  },
  pages: [
    {
      tag: 'order-list',
      name: 'OrderList',
      path: '/orders',
      title: '订单列表',
      description: '查询和筛选订单',
      keywords: ['订单', 'order'],
      exposes: [
        {
          name: 'filterByStatus',
          signature: '(status: string, page?: number) => { status: string; page: number }',
          description: '按状态筛选订单',
          paramNames: ['status', 'page'],
        },
      ],
      rules: [{ name: 'order-rule', instructions: '禁止直接删除订单。' }],
      emits: [{ name: 'order-selected', payloadType: '{ id: string }', description: '选中订单' }],
      dataSources: [{ match: '/api/orders', description: '订单表格数据', fields: ['id', 'status'], primaryKey: 'id' }],
    },
    {
      tag: 'promo-create',
      name: 'PromoCreate',
      path: '/promos/create',
      title: '新建大促',
      description: '配置满减活动',
      keywords: ['活动', '满减'],
      exposes: [
        {
          name: 'prefill',
          signature: '(payload: Record<string, unknown>) => void',
          description: '预填活动表单',
          paramNames: ['payload'],
        },
      ],
    },
  ],
}

test('manifestStore: 精简索引、搜索与按页懒加载缓存', async () => {
  let chunkCalls = 0
  const store = createManifestStore({
    getManifest: () => ({
      ...SAMPLE_MANIFEST,
      pages: [
        ...SAMPLE_MANIFEST.pages,
        { tag: 'lazy-detail', name: 'LazyDetail', path: '/lazy', title: '懒加载详情' },
      ],
    }),
    loadPageChunk: async (tag) => {
      chunkCalls += 1
      if (tag !== 'lazy-detail') return null
      return {
        found: true,
        tag: 'lazy-detail',
        title: '懒加载详情(切片)',
        path: '/lazy',
        rules: [{ name: 'lazy-rule', instructions: '来自懒加载切片的规则。' }],
        exposes: [{ name: 'refreshDetail', signature: '() => void' }],
      }
    },
  })

  const index = store.getManifestIndex()
  assert.equal(index.version, 2)
  assert.equal(index.pages.length, 3)
  assert.equal(index.pages[0].hasRules, true)
  assert.deepEqual(index.pages[0].exposeNames, ['filterByStatus'])
  assert.equal(index.pages[0].dataSourceCount, 1)

  const hits = store.searchPages('满减')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].tag, 'promo-create')

  const first = await store.getPageContext('lazy-detail')
  const second = await store.getPageContext('lazy-detail')
  assert.equal(chunkCalls, 1)
  assert.equal(first.title, '懒加载详情(切片)')
  assert.equal(second.rules?.[0]?.name, 'lazy-rule')
})

test('observationBuffer: 环形淘汰、提前到达零竞态匹配、实时匹配、超时与 dispose', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const buffer = createObservationBuffer(runtime, { maxItems: 3 })

  // 先上报一条，再 wait（验证零竞态命中）
  runtime.emitEvent('page-data', {
    source: 'orders-api',
    page: 'order-list',
    data: { id: 'O-100', total: 1 },
    truncated: false,
    at: Date.now(),
  })
  const early = await buffer.waitForObservation({ source: 'orders-api', contains: 'O-100' }, 200)
  assert.equal(early.status, 'completed')
  assert.equal(early.observations.length, 1)

  // 触发环形淘汰（上限 3）
  for (let i = 1; i <= 4; i += 1) {
    runtime.emitEvent('page-event', { tag: 'order-list', event: `evt-${i}`, payload: i })
  }
  const compact = buffer.getCompactRecent(10)
  assert.equal(compact.length, 3)

  // 实时等待
  const livePromise = buffer.waitForObservation({ event: 'order-selected' }, 300)
  setTimeout(() => {
    runtime.emitEvent('page-event', { tag: 'order-list', event: 'order-selected', payload: { id: 'O-999' } })
  }, 20)
  const live = await livePromise
  assert.equal(live.status, 'completed')
  assert.equal(live.observations[0].event, 'order-selected')

  // 超时
  const timeoutRes = await buffer.waitForObservation({ event: 'never-happens' }, 40)
  assert.equal(timeoutRes.status, 'timed_out')

  // dispose 结算挂起等待者
  const disposedPromise = buffer.waitForObservation({ event: 'after-dispose' }, 500)
  buffer.dispose()
  const disposedRes = await disposedPromise
  assert.equal(disposedRes.status, 'failed')
})

test('browserMcp: 双投影工具、Hydration barrier、命名参数调用、5 类资源、JSON-RPC 与 list_changed', async () => {
  const called = []
  const runtime = createMockRuntime(SAMPLE_MANIFEST, {
    onNavigate(target, helpers) {
      if (target.tag === 'order-list') {
        setTimeout(() => {
          helpers.setPageExposed('order-list', {
            openSearch(keyword) {
              called.push(['openSearch', keyword])
              return { searched: keyword }
            },
            filterByStatus(status, page) {
              called.push(['filterByStatus', status, page])
              return { ok: true, status, page }
            },
          })
        }, 25)
      }
    },
  })

  const mcp = createBrowserMcp(runtime, {
    hydrationTimeoutMs: 400,
    getUserRules: () => [{ name: 'pref', content: '优先中文回复' }],
  })

  const notifications = []
  mcp.subscribe((n) => notifications.push(n))

  // meta 投影固定 5 工具
  const metaTools = mcp.listTools('meta')
  assert.deepEqual(
    metaTools.map((t) => t.name).sort(),
    ['call_page_method', 'recall_page_context', 'render', 'search_pages', 'wait_for_observation'],
  )

  // render 触发 Hydration barrier 等待异步 expose 就绪
  const renderRes = await mcp.callToolRaw('render', { tag: 'order-list' })
  assert.equal(renderRes.ok, true)
  assert.equal(renderRes.data.status, 'done')
  assert.equal(renderRes.data.pageContext.found, true)
  assert.ok(notifications.some((n) => n.method === 'notifications/tools/list_changed'))

  // direct 投影含 shell__openSearch 和 order-list__filterByStatus
  const directNames = mcp.listTools('direct').map((t) => t.name)
  assert.ok(directNames.includes('shell__openSearch'))
  assert.ok(directNames.includes('order-list__filterByStatus'))

  // meta 调用 call_page_method（数组位置参数）
  const metaCall = await mcp.callToolRaw('call_page_method', {
    name: 'filterByStatus',
    args: ['paid', 2],
  })
  assert.equal(metaCall.ok, true)
  assert.deepEqual(metaCall.data.value, { ok: true, status: 'paid', page: 2 })

  // direct 投影调用（paramNames 命名参数映射）
  const directCall = await mcp.callTool('order-list__filterByStatus', { status: 'shipped', page: 3 })
  assert.equal(directCall.isError, undefined)
  assert.deepEqual(directCall.structuredContent.value, { ok: true, status: 'shipped', page: 3 })

  const shellCall = await mcp.callTool('shell__openSearch', { keyword: '耳机' })
  assert.equal(shellCall.isError, undefined)
  assert.deepEqual(shellCall.structuredContent.value, { searched: '耳机' })

  // 5 类 webmcp:// 资源
  const resources = mcp.listResources().map((r) => r.uri)
  for (const uri of [
    'webmcp://manifest',
    'webmcp://page/current',
    'webmcp://page/order-list',
    'webmcp://observations/recent',
    'webmcp://user-rules',
  ]) {
    assert.ok(resources.includes(uri), `missing resource ${uri}`)
    const content = await mcp.readResource(uri)
    assert.equal(content.uri, uri)
    assert.ok(content.text.length > 0)
  }
  const userRulesContent = JSON.parse((await mcp.readResource('webmcp://user-rules')).text)
  assert.equal(userRulesContent[0].name, 'pref')

  // JSON-RPC 2.0 协议与错误码
  const initRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' })
  assert.equal(initRes.result.serverInfo.name, '@webassistant/mcp-browser')

  const pingRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'ping' })
  assert.deepEqual(pingRes.result, {})

  const listToolsRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { projection: 'meta' } })
  assert.equal(listToolsRes.result.tools.length, 5)

  const callToolRes = await mcp.handleJsonRpc({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'search_pages', arguments: { query: '大促' } },
  })
  assert.equal(callToolRes.result.structuredContent[0].tag, 'promo-create')

  const listRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 5, method: 'resources/list' })
  assert.ok(listRes.result.resources.length >= 6)

  const readRes = await mcp.handleJsonRpc({
    jsonrpc: '2.0',
    id: 6,
    method: 'resources/read',
    params: { uri: 'webmcp://manifest' },
  })
  assert.equal(readRes.result.contents[0].uri, 'webmcp://manifest')

  const badReq = await mcp.handleJsonRpc({ jsonrpc: '1.0', id: 7, method: 'ping' })
  assert.equal(badReq.error.code, -32600)

  const notFound = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 8, method: 'unknown/method' })
  assert.equal(notFound.error.code, -32601)

  const invalidParams = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: {} })
  assert.equal(invalidParams.error.code, -32602)

  assert.equal(called.length, 3)
  mcp.dispose()
})

test('webMcpAdapter: 不支持时静默降级，支持时按 list_changed 执行 abort + 重新注册', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const mcp = createBrowserMcp(runtime)

  // 不存在 document.modelContext → 静默 no-op
  const noop = attachWebMcpAdapter(mcp, { modelContext: null })
  assert.equal(typeof noop, 'function')
  noop()

  // mock document.modelContext
  const events = []
  const modelContext = {
    async registerTool(tool, options) {
      events.push({ type: 'register', name: tool.name, signal: options?.signal })
      options?.signal?.addEventListener('abort', () => {
        events.push({ type: 'abort', name: tool.name })
      })
    },
  }

  const detach = attachWebMcpAdapter(mcp, { modelContext })
  await new Promise((r) => setTimeout(r, 30))
  assert.ok(events.some((e) => e.type === 'register' && e.name === 'shell__openSearch'))

  // 切页后触发 notifications/tools/list_changed → 新页面工具注册
  await runtime.navigate({ tag: 'order-list', source: 'host' })
  await new Promise((r) => setTimeout(r, 30))
  assert.ok(events.some((e) => e.type === 'register' && e.name === 'order-list__filterByStatus'))

  // 再切到 promo-create → 旧页工具 abort，新页工具注册
  await runtime.navigate({ tag: 'promo-create', source: 'host' })
  await new Promise((r) => setTimeout(r, 30))
  assert.ok(events.some((e) => e.type === 'abort' && e.name === 'order-list__filterByStatus'))
  assert.ok(events.some((e) => e.type === 'register' && e.name === 'promo-create__prefill'))

  detach()
  assert.ok(events.some((e) => e.type === 'abort' && e.name === 'promo-create__prefill'))
  mcp.dispose()
})

test('windowBridge: 非可枚举 __webmcp、同源 postMessage 往返与跨域拒绝', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const mcp = createBrowserMcp(runtime)

  const listeners = new Set()
  const posted = []
  const fakeWindow = {
    location: { origin: 'https://app.example.com' },
    addEventListener(type, fn) {
      if (type === 'message') listeners.add(fn)
    },
    removeEventListener(type, fn) {
      if (type === 'message') listeners.delete(fn)
    },
    postMessage(data, origin) {
      posted.push({ data, origin })
    },
  }

  const detach = attachWindowBridge(mcp, { targetWindow: fakeWindow })
  const desc = Object.getOwnPropertyDescriptor(fakeWindow, '__webmcp')
  assert.ok(desc)
  assert.equal(desc.enumerable, false)
  assert.equal(fakeWindow.__webmcp.channel, WINDOW_BRIDGE_CHANNEL)

  // 跨域消息应被拒绝
  for (const fn of listeners) {
    fn({
      source: fakeWindow,
      origin: 'https://evil.example.com',
      data: {
        channel: WINDOW_BRIDGE_CHANNEL,
        direction: 'request',
        payload: { jsonrpc: '2.0', id: 'bad', method: 'ping' },
      },
    })
  }
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(posted.filter((p) => p.data.direction === 'response').length, 0)

  // 同源消息正常往返
  for (const fn of listeners) {
    fn({
      source: fakeWindow,
      origin: 'https://app.example.com',
      data: {
        channel: WINDOW_BRIDGE_CHANNEL,
        direction: 'request',
        payload: { jsonrpc: '2.0', id: 'ok-1', method: 'ping' },
      },
    })
  }
  await new Promise((r) => setTimeout(r, 20))
  const responses = posted.filter((p) => p.data.direction === 'response')
  assert.equal(responses.length, 1)
  assert.equal(responses[0].origin, 'https://app.example.com')
  assert.equal(responses[0].data.payload.id, 'ok-1')
  assert.deepEqual(responses[0].data.payload.result, {})

  detach()
  assert.equal('__webmcp' in fakeWindow, false)
  mcp.dispose()
})

test('browserMcp: 切片 manifest（chunkDir）自动按 chunkBaseUrl 懒加载并缓存', async () => {
  const fetchedUrls = []
  const chunkedManifest = {
    version: 2,
    containers: {},
    chunkDir: 'pages',
    pages: [
      {
        tag: 'promo-center',
        name: 'PromoCenter',
        path: '/promos',
        title: '活动中心',
        exposeNames: ['openCreate'],
        hasRules: true,
        dataSourceCount: 1,
      },
    ],
  }
  const runtime = createMockRuntime(chunkedManifest)
  const mcp = createBrowserMcp(runtime, {
    chunkBaseUrl: '/wc',
    fetchImpl: async (url) => {
      fetchedUrls.push(String(url))
      return {
        ok: true,
        async json() {
          return {
            found: true,
            tag: 'promo-center',
            title: '活动中心',
            path: '/promos',
            exposes: [
              {
                name: 'openCreate',
                signature: '(budget: number) => void',
                paramNames: ['budget'],
                inputSchema: { type: 'object', properties: { budget: { type: 'number' } }, required: ['budget'] },
              },
            ],
            rules: [{ name: 'budget-cap', instructions: '单次活动预算上限 10 万。' }],
          }
        },
      }
    },
  })

  // 精简索引保留 exposeNames / hasRules / dataSourceCount
  const index = mcp.getManifestIndex()
  assert.deepEqual(index.pages[0].exposeNames, ['openCreate'])
  assert.equal(index.pages[0].hasRules, true)
  assert.equal(index.pages[0].dataSourceCount, 1)

  // 首次 recall_page_context 触发 HTTP 切片拉取，第二次走内存缓存
  const first = await mcp.callToolRaw('recall_page_context', { tag: 'promo-center' })
  const second = await mcp.callToolRaw('recall_page_context', { tag: 'promo-center' })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.deepEqual(fetchedUrls, ['/wc/pages/promo-center.json'])
  assert.equal(first.data.rules[0].name, 'budget-cap')
  assert.deepEqual(first.data.exposes[0].paramNames, ['budget'])

  mcp.dispose()
})

test('webMcpAdapter & windowBridge: 上报注册/活跃状态，支持用户主动暂停拦截', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const mcp = createBrowserMcp(runtime)

  const states = []
  const registeredTools = new Map()
  const modelContext = {
    async registerTool(tool) {
      registeredTools.set(tool.name, tool)
    },
  }
  const detachWebMcp = attachWebMcpAdapter(mcp, {
    modelContext,
    onStateChange: (st) => states.push({ ...st }),
  })
  await new Promise((r) => setTimeout(r, 30))
  assert.ok(states.some((s) => s.available && s.registeredCount > 0))

  // 通过注册的 execute 触发调用，验证 busy 与 lastActivityAt 上报
  const searchTool = registeredTools.get('search_pages')
  assert.ok(searchTool)
  await searchTool.execute({ query: '订单' })
  assert.ok(states.some((s) => s.busy === true))
  assert.ok(states[states.length - 1].lastActivityAt != null)

  // windowBridge 暂停拦截
  let paused = false
  const activities = []
  const listeners = new Set()
  const fakeWindow = {
    location: { origin: 'https://app.example.com' },
    addEventListener(type, fn) { if (type === 'message') listeners.add(fn) },
    removeEventListener(type, fn) { if (type === 'message') listeners.delete(fn) },
    postMessage() {},
  }
  const detachBridge = attachWindowBridge(mcp, {
    targetWindow: fakeWindow,
    isPaused: () => paused,
    onActivity: (a) => activities.push(a),
  })
  const okRes = await fakeWindow.__webmcp.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'ping' })
  assert.deepEqual(okRes.result, {})
  assert.equal(activities.length, 2)

  paused = true
  const pausedRes = await fakeWindow.__webmcp.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'ping' })
  assert.equal(pausedRes.error.code, -32001)

  detachBridge()
  detachWebMcp()
  mcp.dispose()
})

test('wsBridge: 建连握手、RPC 转发、暂停拦截、通知推送与 kicked 独占切换', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const mcp = createBrowserMcp(runtime)

  const sockets = []
  class FakeWebSocket {
    constructor(url) {
      this.url = url
      this.readyState = 0
      this.sent = []
      this.onopen = null
      this.onmessage = null
      this.onerror = null
      this.onclose = null
      sockets.push(this)
    }
    send(data) {
      this.sent.push(JSON.parse(data))
    }
    close(code = 1000, reason = '') {
      this.readyState = 3
      this.onclose?.({ code, reason })
    }
    open() {
      this.readyState = 1
      this.onopen?.({})
    }
    receive(frame) {
      this.onmessage?.({ data: JSON.stringify(frame) })
    }
  }

  let paused = false
  const states = []
  const bridge = mcp.createWsBridge({
    url: 'ws://127.0.0.1:19527',
    WebSocketImpl: FakeWebSocket,
    isPaused: () => paused,
    onStateChange: (st) => states.push({ ...st }),
    getPageMeta: () => ({
      origin: 'http://47.98.173.30',
      url: 'http://47.98.173.30/#/overview',
      title: '经营总览',
    }),
    reconnectBaseMs: 0,
  })

  bridge.connect({ token: 'secret-1' })
  assert.equal(sockets.length, 1)
  assert.equal(sockets[0].url, 'ws://127.0.0.1:19527?token=secret-1')

  sockets[0].open()
  assert.equal(sockets[0].sent[0].type, 'hello')
  assert.equal(sockets[0].sent[0].origin, 'http://47.98.173.30')

  sockets[0].receive({ type: 'welcome', serverVersion: '0.1.0', clientName: 'cursor-vscode' })
  assert.equal(bridge.getState().status, 'connected')
  assert.equal(bridge.getState().clientName, 'cursor-vscode')

  // RPC 请求转发
  sockets[0].receive({
    type: 'rpc_request',
    id: 'req-1',
    request: { jsonrpc: '2.0', id: 10, method: 'tools/list' },
  })
  await new Promise((r) => setTimeout(r, 20))
  const rpcResp = sockets[0].sent.find((f) => f.type === 'rpc_response' && f.id === 'req-1')
  assert.ok(rpcResp)
  assert.ok(Array.isArray(rpcResp.response.result.tools))

  // 暂停拦截
  paused = true
  sockets[0].receive({
    type: 'rpc_request',
    id: 'req-2',
    request: { jsonrpc: '2.0', id: 11, method: 'ping' },
  })
  await new Promise((r) => setTimeout(r, 15))
  const pausedResp = sockets[0].sent.find((f) => f.type === 'rpc_response' && f.id === 'req-2')
  assert.equal(pausedResp.response.error.code, -32001)
  paused = false

  // 路由导航应自动推送 state 与 notification
  await runtime.navigate({ tag: 'order-list' })
  assert.ok(sockets[0].sent.some((f) => f.type === 'state' && f.currentTag === 'order-list'))
  assert.ok(
    sockets[0].sent.some(
      (f) => f.type === 'notification' && f.notification.method === 'notifications/tools/list_changed',
    ),
  )

  // kicked 独占移交：立即断开且不再重连
  sockets[0].receive({ type: 'kicked', reason: '控制权已移交至其他页面' })
  assert.equal(bridge.getState().status, 'disconnected')
  assert.match(bridge.getState().error, /移交/)

  bridge.dispose()
  mcp.dispose()
})

test('wsBridge: 双向心跳统计 RTT，看门狗超时自动判定假死断连', async () => {
  const runtime = createMockRuntime(SAMPLE_MANIFEST)
  const mcp = createBrowserMcp(runtime)

  let sock = null
  class FakeWebSocket {
    constructor() {
      this.readyState = 0
      this.sent = []
      this.closed = false
      sock = this
    }
    send(data) {
      this.sent.push(JSON.parse(data))
    }
    close(code = 1000, reason = '') {
      this.closed = true
      this.readyState = 3
      this.onclose?.({ code, reason })
    }
    open() {
      this.readyState = 1
      this.onopen?.({})
    }
    receive(frame) {
      this.onmessage?.({ data: JSON.stringify(frame) })
    }
  }

  const bridge = mcp.createWsBridge({
    WebSocketImpl: FakeWebSocket,
    reconnectBaseMs: 0,
    heartbeatMs: 25,
    heartbeatTimeoutMs: 90,
  })

  bridge.connect()
  sock.open()
  sock.receive({ type: 'welcome', serverVersion: '0.2.0', clientName: 'cursor' })
  assert.equal(bridge.getState().status, 'connected')

  // 等待浏览器主动发 ping 并回 pong，验证 RTT 统计
  await new Promise((r) => setTimeout(r, 40))
  const pingFrame = sock.sent.find((f) => f.type === 'ping')
  assert.ok(pingFrame && typeof pingFrame.ts === 'number')
  sock.receive({ type: 'pong', ts: pingFrame.ts })
  assert.ok(typeof bridge.getState().latencyMs === 'number')
  assert.ok(bridge.getState().lastHeartbeatAt != null)

  // 停止回包超过 heartbeatTimeoutMs，看门狗应主动关闭连接防止假死
  await new Promise((r) => setTimeout(r, 120))
  assert.equal(sock.closed, true)

  bridge.dispose()
  mcp.dispose()
})

test('manifestStore & toolExecutor: shell 索引与工具描述自动裁掉冗长返回值联合类型，防止底层业务枚举泄漏到外层', () => {
  const verboseManifest = {
    version: 2,
    shell: {
      exposes: [
        {
          name: 'openOverlay',
          signature:
            '(input: { kind: "sku-adjust" | "refund-care" }) => { instanceId: string; state: { solution: "加急补发 + 优惠券" | "仅退款不退货"; couponAmount: number; note: string } }',
          description: '打开独立子 MCP 浮层',
          inputSchema: {
            type: 'object',
            properties: {
              input: { type: 'object', properties: { kind: { type: 'string' } }, required: ['kind'] },
            },
            required: ['input'],
          },
          paramNames: ['input'],
        },
      ],
    },
    pages: [],
  }
  const runtime = createMockRuntime(verboseManifest)
  const mcp = createBrowserMcp(runtime)

  const idx = mcp.getManifestIndex()
  assert.equal(idx.shell.exposes[0].signature, '(input: { kind: "sku-adjust" | "refund-care" })')
  assert.ok(!idx.shell.exposes[0].signature.includes('加急补发'))

  const openOverlayTool = mcp.listTools('direct').find((t) => t.name === 'shell__openOverlay')
  assert.ok(openOverlayTool)
  assert.equal(openOverlayTool.description, '打开独立子 MCP 浮层')
  assert.ok(!openOverlayTool.description.includes('加急补发'))

  mcp.dispose()
})

test('manifestStore & toolExecutor: 方法执行策略映射到 MCP annotations 与返回值 requiresUserConfirmation / policyHint', async () => {
  const policyManifest = {
    version: 2,
    policies: {
      'finance-confirm': {
        label: '财务复核',
        prompt: '涉及金额变动，仅预填参数并提示人工核对。',
        annotations: { readOnlyHint: false, destructiveHint: true },
        requiresUserConfirmation: true,
        resultHint: '请提醒用户在页面核对金额后点击确认。',
      },
    },
    pages: [
      {
        tag: 'billing',
        name: 'Billing',
        path: '/billing',
        framework: 'vue',
        exposes: [
          {
            name: 'listBills',
            description: '查询账单列表',
            policies: ['read'],
          },
          {
            name: 'prefillRefund',
            description: '预填退款表单',
            policies: ['finance-confirm'],
          },
        ],
      },
    ],
  }
  const runtime = createMockRuntime(policyManifest, {
    onNavigate(target, helpers) {
      if (target.tag === 'billing') {
        helpers.setPageExposed('billing', {
          listBills: () => [{ id: 'B-1' }],
          prefillRefund: () => ({ open: true }),
        })
      }
    },
  })
  const mcp = createBrowserMcp(runtime)
  await mcp.callToolRaw('render', { tag: 'billing' })

  const idx = mcp.getManifestIndex()
  assert.ok(idx.policies['finance-confirm'])
  assert.equal(idx.policies['finance-confirm'].label, '财务复核')

  const directTools = mcp.listTools('direct')
  const listTool = directTools.find((t) => t.name === 'billing__listBills')
  const refundTool = directTools.find((t) => t.name === 'billing__prefillRefund')
  assert.equal(listTool.description, '[read] 查询账单列表')
  assert.equal(listTool.annotations.readOnlyHint, true)
  assert.equal(refundTool.description, '[finance-confirm] 预填退款表单')
  assert.equal(refundTool.annotations.destructiveHint, true)

  const readRes = await mcp.callToolRaw('call_page_method', { name: 'listBills' })
  assert.equal(readRes.ok, true)
  assert.equal(readRes.data.requiresUserConfirmation, undefined)

  const refundRes = await mcp.callToolRaw('call_page_method', { name: 'prefillRefund' })
  assert.equal(refundRes.ok, true)
  assert.deepEqual(refundRes.data.policies, ['finance-confirm'])
  assert.equal(refundRes.data.requiresUserConfirmation, true)
  assert.equal(refundRes.data.policyHint, '请提醒用户在页面核对金额后点击确认。')

  mcp.dispose()
})

test('browserMcp: 切片模式下 listTools 不会毒化缓存，异步切片到达后发出 tools/list_changed 并列出当前页工具', async () => {
  const slicedManifest = {
    version: 2,
    chunkDir: 'pages',
    pages: [
      {
        tag: 'product-list',
        name: 'ProductList',
        path: '/products',
        framework: 'vue',
        exposeNames: ['batchRestock'],
      },
    ],
  }
  const runtime = createMockRuntime(slicedManifest)
  await runtime.navigate({ tag: 'product-list' })
  let fetchCount = 0
  const mcp = createBrowserMcp(runtime, {
    loadPageChunk: async (tag) => {
      fetchCount += 1
      await new Promise((r) => setTimeout(r, 20))
      return {
        found: true,
        tag,
        exposes: [{ name: 'batchRestock', description: '批量自动补货', policies: ['batch-auto'] }],
      }
    },
  })
  const notices = []
  mcp.subscribe((n) => notices.push(n))

  // 切片尚未回来时先同步调 listTools（触发 getPageContextSync），不应毒化缓存
  mcp.listTools('direct')
  await new Promise((r) => setTimeout(r, 60))

  assert.equal(fetchCount, 1)
  assert.ok(notices.some((n) => n.method === 'notifications/tools/list_changed'))
  const pageTool = mcp.listTools('direct').find((t) => t.name === 'product-list__batchRestock')
  assert.ok(pageTool)
  assert.equal(pageTool.description, '[batch-auto] 批量自动补货')
  mcp.dispose()
})



