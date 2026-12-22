// client-mcp 模式单测：ManifestService MANIFEST_PATH=none 启动、跨应用会话隔离、
// SERVER_RULES 注入、validateManifestIndex 限额与 traceText 新增步骤文案。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ManifestIndex } from '@webassistant/protocol'
import { ManifestService } from '../src/manifest/manifest.service.js'
import { validateManifestIndex } from '../src/gateway/guard.js'
import { describeToolStep } from '../src/agent/traceText.js'

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const prev = new Map<string, string | undefined>()
  for (const [k, v] of Object.entries(vars)) {
    prev.set(k, process.env[k])
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  const restore = () => {
    for (const [k, v] of prev.entries()) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
  try {
    const out = fn()
    if (out && typeof (out as Promise<void>).then === 'function') {
      return (out as Promise<void>).finally(restore)
    }
    restore()
    return out
  } catch (err) {
    restore()
    throw err
  }
}

const APP_A_INDEX: ManifestIndex = {
  version: 2,
  rules: [{ name: 'a-global', instructions: 'AppA 货币单位为 CNY。' }],
  shell: {
    exposes: [
      {
        name: 'openQuickSearch',
        signature: '(query: string) => void',
        description: '打开 AppA 全局搜索',
      },
    ],
  },
  pages: [
    {
      tag: 'a-orders',
      name: 'OrderList',
      path: '/orders',
      title: '订单中心',
      description: '查看并筛选订单',
      exampleQueries: ['查看最近订单'],
      exposeNames: ['filterOrders'],
      hasRules: true,
    },
  ],
}

const APP_B_INDEX: ManifestIndex = {
  version: 2,
  rules: [{ name: 'b-global', instructions: 'AppB 金额单位为 USD。' }],
  pages: [
    {
      tag: 'b-ledger',
      name: 'Ledger',
      path: '/ledger',
      title: '记账本',
      description: '新增与查看日常账目',
      exampleQueries: ['打开记账本'],
      exposeNames: ['openAddEntry'],
      hasRules: false,
    },
  ],
}

test('ManifestService: MANIFEST_PATH=none 启动不抛 ENOENT 且返回空 manifest', async () => {
  await withEnv({ MANIFEST_URL: '', MANIFEST_PATH: 'none' }, async () => {
    const svc = new ManifestService()
    await svc.onModuleInit()
    const manifest = svc.getManifest()
    assert.equal(manifest.version, 2)
    assert.deepEqual(manifest.pages, [])
    svc.onModuleDestroy()
  })
})

test('ManifestService: 两个不同应用的 ManifestIndex 会话完全隔离且支持 SERVER_RULES 注入', async () => {
  await withEnv(
    {
      MANIFEST_URL: '',
      MANIFEST_PATH: 'none',
      WELCOME_ENABLED: '1',
      WELCOME_MESSAGE: '',
      SERVER_RULES: '所有写操作均需人工二次确认。',
    },
    async () => {
      const svc = new ManifestService()
      await svc.onModuleInit()

      const welcomeA = svc.buildWelcomeForIndex(APP_A_INDEX)
      const welcomeB = svc.buildWelcomeForIndex(APP_B_INDEX)
      assert.ok(welcomeA && welcomeB)
      assert.equal(welcomeA.capabilities[0].tag, 'a-orders')
      assert.equal(welcomeB.capabilities[0].tag, 'b-ledger')
      assert.match(welcomeA.text, /订单中心/)
      assert.doesNotMatch(welcomeA.text, /记账本/)
      assert.match(welcomeB.text, /记账本/)
      assert.doesNotMatch(welcomeB.text, /订单中心/)

      const promptA = svc.buildAgentContextForSession({
        clientMcp: true,
        manifestIndex: APP_A_INDEX,
        currentPage: { tag: 'a-orders', params: {}, source: 'host', at: Date.now() },
        pageExposedKeys: { 'a-orders': ['filterOrders', 'openQuickSearch'] },
        currentPageSnapshot: {
          tag: 'a-orders',
          title: '订单中心',
          path: '/orders',
          exposedKeys: ['filterOrders', 'openQuickSearch'],
          pageContext: {
            found: true,
            tag: 'a-orders',
            title: '订单中心',
            path: '/orders',
            exposes: [
              {
                name: 'filterOrders',
                signature: '(status: string) => void',
                description: '按状态筛选订单',
              },
            ],
            rules: [{ name: 'refund-cap', instructions: '单笔退款不超过 500 元。' }],
          },
          recentObservations: [
            {
              type: 'page.data',
              source: 'orders-table',
              page: 'a-orders',
              data: { total: 42 },
              truncated: false,
              at: Date.now(),
            },
          ],
        },
        recentObservations: [],
      })

      const promptB = svc.buildAgentContextForSession({
        clientMcp: true,
        manifestIndex: APP_B_INDEX,
        currentPage: { tag: 'b-ledger', params: {}, source: 'host', at: Date.now() },
        pageExposedKeys: { 'b-ledger': ['openAddEntry'] },
        recentObservations: [],
      })

      // 服务端全局规则注入
      assert.match(promptA, /SERVER_RULES/)
      assert.match(promptA, /所有写操作均需人工二次确认/)
      assert.match(promptB, /所有写操作均需人工二次确认/)

      // AppA 与 AppB 严格隔离
      assert.match(promptA, /AppA 货币单位为 CNY/)
      assert.match(promptA, /<a-orders>/)
      assert.match(promptA, /openQuickSearch/)
      assert.match(promptA, /单笔退款不超过 500 元/)
      assert.match(promptA, /"total":42/)
      // 全局 Shell 方法不重复出现在当前页可用方法段
      const currentSectionA = promptA.split('[当前页 <a-orders> 可用方法]')[1] ?? ''
      assert.match(currentSectionA, /filterOrders\(status: string\)/)
      assert.doesNotMatch(currentSectionA, /openQuickSearch/)
      assert.doesNotMatch(promptA, /b-ledger/)

      assert.match(promptB, /AppB 金额单位为 USD/)
      assert.match(promptB, /<b-ledger>/)
      assert.doesNotMatch(promptB, /a-orders/)
      assert.doesNotMatch(promptB, /单笔退款不超过 500 元/)

      svc.onModuleDestroy()
    },
  )
})

test('guard.validateManifestIndex: 接受合法索引并拒绝非法版本/超多页/超大体积', () => {
  assert.deepEqual(validateManifestIndex(APP_A_INDEX), { ok: true })
  assert.equal(validateManifestIndex(null).ok, false)
  assert.equal(validateManifestIndex({ version: 1, pages: [] }).ok, false)
  assert.equal(validateManifestIndex({ version: 2, pages: 'bad' }).ok, false)
  assert.equal(validateManifestIndex({ version: 2, pages: [{ tag: '', name: 'X' }] }).ok, false)

  const tooManyPages = {
    version: 2,
    pages: Array.from({ length: 201 }, (_, i) => ({
      tag: `page-${i}`,
      name: `Page${i}`,
      path: `/p/${i}`,
    })),
  }
  const manyRes = validateManifestIndex(tooManyPages)
  assert.equal(manyRes.ok, false)
  if (!manyRes.ok) assert.equal(manyRes.code, 'MANIFEST_INDEX_TOO_MANY_PAGES')

  const oversized = {
    version: 2,
    pages: [
      {
        tag: 'big',
        name: 'Big',
        path: '/big',
        description: 'x'.repeat(270 * 1024),
      },
    ],
  }
  const bigRes = validateManifestIndex(oversized)
  assert.equal(bigRes.ok, false)
  if (!bigRes.ok) assert.equal(bigRes.code, 'MANIFEST_INDEX_TOO_LARGE')
})

test('traceText.describeToolStep: 格式化 recall_page_context 与 search_pages', () => {
  assert.deepEqual(describeToolStep('recall_page_context', { tag: 'a-orders' }), {
    text: '正在读取页面上下文 <a-orders>',
    target: 'a-orders',
  })
  assert.deepEqual(describeToolStep('search_pages', { query: '订单' }), {
    text: '正在检索页面「订单」',
    target: '订单',
  })
})

test('ManifestService: 本地文件模式加载带 chunkDir 的切片 manifest 时自动合并 pages/<tag>.json', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const path = await import('node:path')
  const dir = mkdtempSync(path.join(tmpdir(), 'wa-chunked-manifest-'))
  const manifestPath = path.join(dir, 'manifest.json')
  mkdirSync(path.join(dir, 'pages'), { recursive: true })
  writeFileSync(
    manifestPath,
    JSON.stringify({
      version: 2,
      containers: {},
      chunkDir: 'pages',
      pages: [
        {
          tag: 'promo-list',
          name: 'PromoList',
          path: '/promos',
          title: '活动列表',
          framework: 'vue',
          exposeNames: ['openCreate'],
          hasRules: true,
        },
      ],
    }),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'pages', 'promo-list.json'),
    JSON.stringify({
      found: true,
      tag: 'promo-list',
      title: '活动列表',
      path: '/promos',
      exposes: [{ name: 'openCreate', signature: '(title: string) => void' }],
      rules: [{ name: 'cap', instructions: '预算不得超标。' }],
    }),
    'utf8',
  )

  try {
    await withEnv({ MANIFEST_URL: '', MANIFEST_PATH: manifestPath }, async () => {
      const svc = new ManifestService()
      await svc.onModuleInit()
      const recall = svc.buildPageRecall('promo-list')
      assert.equal(recall.found, true)
      assert.equal(recall.exposes?.[0]?.name, 'openCreate')
      assert.equal(recall.rules?.[0]?.name, 'cap')
      svc.onModuleDestroy()
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
