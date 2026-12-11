import test from 'node:test'
import assert from 'node:assert/strict'
import type { IncomingMessage } from 'node:http'
import {
  AbuseGuard,
  isOriginAllowed,
  readGuardConfig,
  resolveClientIp,
} from '../src/gateway/guard.js'

test('readGuardConfig：缺省值与环境变量覆盖（0 = 关闭限制）', () => {
  const defaults = readGuardConfig({})
  assert.equal(defaults.maxConnections, 200)
  assert.equal(defaults.maxConnPerIp, 5)
  assert.equal(defaults.chatPerMinPerIp, 15)
  assert.equal(defaults.chatPerDayPerIp, 200)
  assert.equal(defaults.maxTurnsPerSession, 50)
  assert.equal(defaults.maxInputChars, 4000)
  assert.equal(defaults.trustProxy, true)
  assert.deepEqual(defaults.allowedOrigins, [])

  const custom = readGuardConfig({
    WS_MAX_CONN_PER_IP: '3',
    CHAT_RATE_LIMIT_PER_MIN: '0',
    TRUST_PROXY: 'false',
    WS_ALLOWED_ORIGINS: 'https://a.example.com/, https://b.example.com',
  })
  assert.equal(custom.maxConnPerIp, 3)
  assert.equal(custom.chatPerMinPerIp, 0)
  assert.equal(custom.trustProxy, false)
  assert.deepEqual(custom.allowedOrigins, ['https://a.example.com', 'https://b.example.com'])
})

test('resolveClientIp：优先反代头并归一化 IPv4-mapped IPv6，关掉 trustProxy 时只读 socket', () => {
  const req = {
    headers: {
      'x-forwarded-for': '203.0.113.9, 10.0.0.1',
      'x-real-ip': '198.51.100.2',
    },
    socket: { remoteAddress: '::ffff:127.0.0.1' },
  } as unknown as IncomingMessage

  assert.equal(resolveClientIp(req, true), '203.0.113.9')
  assert.equal(resolveClientIp(req, false), '127.0.0.1')
})

test('isOriginAllowed：空列表放行，非空列表精确匹配（忽略尾斜杠）', () => {
  assert.equal(isOriginAllowed(undefined, []), true)
  assert.equal(isOriginAllowed('https://demo.example.com/', ['https://demo.example.com']), true)
  assert.equal(isOriginAllowed('https://evil.example.com', ['https://demo.example.com']), false)
  assert.equal(isOriginAllowed(undefined, ['https://demo.example.com']), false)
})

test('AbuseGuard：单 IP 并发连接与全局连接上限（拒绝时不涨计数、释放后恢复）', () => {
  const guard = new AbuseGuard({
    ...readGuardConfig({}),
    maxConnections: 3,
    maxConnPerIp: 2,
  })
  assert.equal(guard.acquireConnection('1.1.1.1').ok, true)
  assert.equal(guard.acquireConnection('1.1.1.1').ok, true)
  const overIp = guard.acquireConnection('1.1.1.1')
  assert.equal(overIp.ok, false)
  if (!overIp.ok) assert.equal(overIp.code, 'MAX_CONN_PER_IP')

  assert.equal(guard.acquireConnection('2.2.2.2').ok, true)
  const overGlobal = guard.acquireConnection('3.3.3.3')
  assert.equal(overGlobal.ok, false)
  if (!overGlobal.ok) assert.equal(overGlobal.code, 'MAX_CONNECTIONS')

  guard.releaseConnection('1.1.1.1')
  assert.equal(guard.acquireConnection('1.1.1.1').ok, true)
  assert.equal(guard.getStats().totalActive, 3)
})

test('AbuseGuard：分钟滑窗 / 日额度 / 单会话轮次 / 输入长度限制', () => {
  let now = 1_000_000
  const guard = new AbuseGuard(
    {
      ...readGuardConfig({}),
      chatPerMinPerIp: 2,
      chatPerDayPerIp: 3,
      maxTurnsPerSession: 4,
      maxInputChars: 10,
    },
    () => now,
  )

  const tooLong = guard.checkAndRecordChat('1.1.1.1', '01234567890', 0)
  assert.equal(tooLong.ok, false)
  if (!tooLong.ok) assert.equal(tooLong.code, 'INPUT_TOO_LONG')

  const overTurns = guard.checkAndRecordChat('1.1.1.1', 'hi', 4)
  assert.equal(overTurns.ok, false)
  if (!overTurns.ok) assert.equal(overTurns.code, 'SESSION_MAX_TURNS')

  assert.equal(guard.checkAndRecordChat('1.1.1.1', 'a', 0).ok, true)
  assert.equal(guard.checkAndRecordChat('1.1.1.1', 'b', 1).ok, true)
  const minLimited = guard.checkAndRecordChat('1.1.1.1', 'c', 2)
  assert.equal(minLimited.ok, false)
  if (!minLimited.ok) {
    assert.equal(minLimited.code, 'RATE_LIMIT_MINUTE')
    assert.ok((minLimited.retryAfterSec ?? 0) >= 1)
  }

  // 过 61 秒分钟窗口恢复，第 3 次通过，第 4 次触发日额度
  now += 61_000
  assert.equal(guard.checkAndRecordChat('1.1.1.1', 'c', 2).ok, true)
  const dayLimited = guard.checkAndRecordChat('1.1.1.1', 'd', 3)
  assert.equal(dayLimited.ok, false)
  if (!dayLimited.ok) assert.equal(dayLimited.code, 'RATE_LIMIT_DAY')
})
