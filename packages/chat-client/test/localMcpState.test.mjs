import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildChromeDevToolsMcpConfig,
  buildLocalAgentPromptHint,
  buildWebAssistantMcpConfig,
  createInitialLocalMcpState,
  resolveDockRuntimeView,
} from '../src/lib/localMcpState.ts'

test('resolveDockRuntimeView: 本地客户端优先，未检测到时按 provider 兜底', () => {
  // 仅服务端模式始终展示 server-chat
  assert.equal(
    resolveDockRuntimeView({ provider: 'server', localStatus: 'active', preferredView: 'local' }),
    'server-chat',
  )

  // both 模式：未检测到本地 MCP 时默认走 server-chat
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'listening', preferredView: 'auto' }),
    'server-chat',
  )
  // both 模式：用户主动切到本地视图 → 进入 local-listening
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'listening', preferredView: 'local' }),
    'local-listening',
  )
  // both 模式：一旦检测到本地客户端已对接（ready / active）→ 优先切入 local-connected
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'ready', preferredView: 'auto' }),
    'local-connected',
  )
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'active', preferredView: 'local' }),
    'local-connected',
  )
  // both 模式：用户明确切回服务端 → server-chat
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'ready', preferredView: 'server' }),
    'server-chat',
  )
  // both 模式：用户主动中断（paused）+ auto → 自动回落 server-chat
  assert.equal(
    resolveDockRuntimeView({ provider: 'both', localStatus: 'paused', preferredView: 'auto' }),
    'server-chat',
  )

  // local 模式：未连接 → local-listening；已对接 → local-connected；已中断 → local-paused
  assert.equal(
    resolveDockRuntimeView({ provider: 'local', localStatus: 'listening', preferredView: 'auto' }),
    'local-listening',
  )
  assert.equal(
    resolveDockRuntimeView({ provider: 'local', localStatus: 'active', preferredView: 'auto' }),
    'local-connected',
  )
  assert.equal(
    resolveDockRuntimeView({ provider: 'local', localStatus: 'paused', preferredView: 'auto' }),
    'local-paused',
  )
})

test('createInitialLocalMcpState 与 chrome-devtools-mcp 配置生成', () => {
  assert.equal(createInitialLocalMcpState(false).status, 'disabled')
  assert.equal(createInitialLocalMcpState(true, false).status, 'listening')
  assert.equal(createInitialLocalMcpState(true, true).status, 'paused')

  const defaultCfg = JSON.parse(buildChromeDevToolsMcpConfig())
  assert.ok(defaultCfg.mcpServers['chrome-devtools'].args.includes('--categoryExperimentalWebmcp'))
  assert.ok(defaultCfg.mcpServers['chrome-devtools'].args.includes('--chromeArg=--enable-features=WebMCP'))

  const attachedCfg = JSON.parse(buildChromeDevToolsMcpConfig('http://127.0.0.1:9222'))
  assert.ok(attachedCfg.mcpServers['chrome-devtools'].args.includes('--browserUrl=http://127.0.0.1:9222'))

  const wsCfg = JSON.parse(buildWebAssistantMcpConfig({ port: 19528, token: 'abc' }))
  assert.deepEqual(wsCfg.mcpServers.webassistant.args, [
    '-y',
    '@webassistant/mcp-server',
    '--port=19528',
    '--token=abc',
  ])

  const prompt = buildLocalAgentPromptHint('http://47.98.173.30/overview', 'store-overview')
  assert.match(prompt, /store-overview/)
  assert.match(prompt, /get_site_rules/)
})
