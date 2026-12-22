// 公网防刷兜底：连接数上限 / 单 IP 并发连接 / 滑窗频率限制 / 单会话轮次 / 输入长度 / Origin 白名单。
//
// 所有阈值均可经环境变量覆盖（设为 0 表示关闭该项限制，方便本地压测）；
// 纯 TypeScript 实现、零外部依赖，便于单测与在网关/适配器两层复用。
import type { IncomingMessage } from 'node:http'

export interface GuardConfig {
  /** 单条 WebSocket 帧最大字节数（默认 128 KB；0 = 不限制） */
  maxPayloadBytes: number
  /** 全局并发 WebSocket 连接上限（默认 200；0 = 不限制） */
  maxConnections: number
  /** 单 IP 并发 WebSocket 连接上限（默认 5；0 = 不限制） */
  maxConnPerIp: number
  /** 单 IP 每分钟最多发起的 chat.send 次数（默认 15；0 = 不限制） */
  chatPerMinPerIp: number
  /** 单 IP 每日（滑动 24h）最多发起的 chat.send 次数（默认 200；0 = 不限制） */
  chatPerDayPerIp: number
  /** 单次会话（连接）最多轮次（默认 50；0 = 不限制） */
  maxTurnsPerSession: number
  /** 单条用户输入最大字符数（默认 4000；0 = 不限制） */
  maxInputChars: number
  /** 是否信任反代头（CF-Connecting-IP / X-Forwarded-For / X-Real-IP），默认 true */
  trustProxy: boolean
  /** 允许建立 WS 的 Origin 白名单（为空数组表示不限制） */
  allowedOrigins: string[]
}

export type GuardDecision =
  | { ok: true }
  | { ok: false; code: string; message: string; retryAfterSec?: number }

const ONE_MINUTE_MS = 60_000
const ONE_DAY_MS = 24 * 60 * 60_000

function parseNonNegativeInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback
  const v = raw.trim().toLowerCase()
  if (v === '0' || v === 'false' || v === 'off' || v === 'no') return false
  if (v === '1' || v === 'true' || v === 'on' || v === 'yes') return true
  return fallback
}

function parseOriginList(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

export function readGuardConfig(env: NodeJS.ProcessEnv = process.env): GuardConfig {
  return {
    maxPayloadBytes: parseNonNegativeInt(env.WS_MAX_PAYLOAD_BYTES, 512 * 1024),
    maxConnections: parseNonNegativeInt(env.WS_MAX_CONNECTIONS, 200),
    maxConnPerIp: parseNonNegativeInt(env.WS_MAX_CONN_PER_IP, 5),
    chatPerMinPerIp: parseNonNegativeInt(env.CHAT_RATE_LIMIT_PER_MIN, 15),
    chatPerDayPerIp: parseNonNegativeInt(env.CHAT_RATE_LIMIT_PER_DAY, 200),
    maxTurnsPerSession: parseNonNegativeInt(env.SESSION_MAX_TURNS, 50),
    maxInputChars: parseNonNegativeInt(env.CHAT_MAX_INPUT_CHARS, 4000),
    trustProxy: parseBool(env.TRUST_PROXY, true),
    allowedOrigins: parseOriginList(env.WS_ALLOWED_ORIGINS),
  }
}

function normalizeIp(raw: string | undefined): string {
  if (!raw) return 'unknown'
  const trimmed = raw.trim()
  if (!trimmed) return 'unknown'
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed
}

/** 从 HTTP Upgrade 请求提取客户端 IP（支持 Cloudflare / Nginx / Caddy 反代头） */
export function resolveClientIp(req: IncomingMessage | undefined, trustProxy = true): string {
  if (!req) return 'unknown'
  if (trustProxy) {
    const cf = req.headers['cf-connecting-ip']
    if (typeof cf === 'string' && cf.trim()) return normalizeIp(cf)
    const xff = req.headers['x-forwarded-for']
    if (typeof xff === 'string' && xff.trim()) {
      const first = xff.split(',')[0]
      if (first?.trim()) return normalizeIp(first)
    }
    const realIp = req.headers['x-real-ip']
    if (typeof realIp === 'string' && realIp.trim()) return normalizeIp(realIp)
  }
  return normalizeIp(req.socket?.remoteAddress)
}

/** 校验 Origin 是否在白名单内；白名单为空时放行 */
export function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (allowedOrigins.length === 0) return true
  if (!origin) return false
  const normalized = origin.trim().replace(/\/+$/, '')
  return allowedOrigins.includes(normalized)
}

const MAX_MANIFEST_INDEX_PAGES = 200
const MAX_MANIFEST_INDEX_BYTES = 256 * 1024

/** 校验浏览器握手上传的精简 ManifestIndex（防止伪造超大索引耗尽内存 / Prompt Token） */
export function validateManifestIndex(index: unknown): GuardDecision {
  if (!index || typeof index !== 'object' || Array.isArray(index)) {
    return { ok: false, code: 'INVALID_MANIFEST_INDEX', message: 'manifestIndex 必须是对象。' }
  }
  const candidate = index as { version?: unknown; pages?: unknown }
  if (candidate.version !== 2) {
    return {
      ok: false,
      code: 'INVALID_MANIFEST_INDEX',
      message: `不支持的 manifestIndex 版本：${String(candidate.version)}`,
    }
  }
  if (!Array.isArray(candidate.pages)) {
    return { ok: false, code: 'INVALID_MANIFEST_INDEX', message: 'manifestIndex.pages 必须是数组。' }
  }
  if (candidate.pages.length > MAX_MANIFEST_INDEX_PAGES) {
    return {
      ok: false,
      code: 'MANIFEST_INDEX_TOO_MANY_PAGES',
      message: `manifestIndex.pages 超出上限（最多 ${MAX_MANIFEST_INDEX_PAGES} 页）。`,
    }
  }
  for (const page of candidate.pages) {
    if (!page || typeof page !== 'object' || typeof (page as { tag?: unknown }).tag !== 'string' || !(page as { tag: string }).tag) {
      return { ok: false, code: 'INVALID_MANIFEST_INDEX', message: 'manifestIndex.pages[] 缺少有效 tag。' }
    }
    if (typeof (page as { name?: unknown }).name !== 'string') {
      return {
        ok: false,
        code: 'INVALID_MANIFEST_INDEX',
        message: `manifestIndex.pages[${(page as { tag: string }).tag}] 缺少有效 name。`,
      }
    }
  }
  let serializedBytes = 0
  try {
    serializedBytes = Buffer.byteLength(JSON.stringify(index), 'utf8')
  } catch {
    return { ok: false, code: 'INVALID_MANIFEST_INDEX', message: 'manifestIndex 无法序列化为 JSON。' }
  }
  if (serializedBytes > MAX_MANIFEST_INDEX_BYTES) {
    return {
      ok: false,
      code: 'MANIFEST_INDEX_TOO_LARGE',
      message: `manifestIndex 体积超出上限（${serializedBytes}B > ${MAX_MANIFEST_INDEX_BYTES}B）。`,
    }
  }
  return { ok: true }
}

/**
 * 内存防刷守卫（单实例足够；多副本部署时可在 Nginx/Caddy 层再叠加限流）。
 *
 * - 连接计数：acquireConnection / releaseConnection 成对调用
 * - 对话限流：checkAndRecordChat 在发起 agent.run 之前调用
 */
export class AbuseGuard {
  private readonly activeByIp = new Map<string, number>()
  private totalActive = 0
  /** 每个 IP 的近期 chat.send 时间戳（仅保留最近 24h 内记录） */
  private readonly chatHistoryByIp = new Map<string, number[]>()

  constructor(
    readonly config: GuardConfig = readGuardConfig(),
    private readonly now: () => number = () => Date.now(),
  ) {}

  validateManifestIndex(index: unknown): GuardDecision {
    return validateManifestIndex(index)
  }

  /** 尝试登记一条新 WS 连接；超限时拒绝且不增加计数 */
  acquireConnection(ip: string): GuardDecision {
    if (this.config.maxConnections > 0 && this.totalActive >= this.config.maxConnections) {
      return {
        ok: false,
        code: 'MAX_CONNECTIONS',
        message: '当前在线人数较多，服务连接已达上限，请稍后再试。',
      }
    }
    const current = this.activeByIp.get(ip) ?? 0
    if (this.config.maxConnPerIp > 0 && current >= this.config.maxConnPerIp) {
      return {
        ok: false,
        code: 'MAX_CONN_PER_IP',
        message: `当前网络同时打开的连接数已达上限（最多 ${this.config.maxConnPerIp} 个），请关闭多余标签页后再试。`,
      }
    }
    this.activeByIp.set(ip, current + 1)
    this.totalActive += 1
    return { ok: true }
  }

  /** 释放一条已登记的 WS 连接 */
  releaseConnection(ip: string): void {
    const current = this.activeByIp.get(ip) ?? 0
    if (current <= 1) this.activeByIp.delete(ip)
    else this.activeByIp.set(ip, current - 1)
    if (this.totalActive > 0) this.totalActive -= 1
  }

  /** 检查并记账一次 chat.send；拒绝时不消耗额度 */
  checkAndRecordChat(ip: string, text: string, currentSessionTurns: number): GuardDecision {
    if (this.config.maxInputChars > 0 && text.length > this.config.maxInputChars) {
      return {
        ok: false,
        code: 'INPUT_TOO_LONG',
        message: `输入内容过长（当前 ${text.length} 字，上限 ${this.config.maxInputChars} 字），请精简后再发送。`,
      }
    }

    if (this.config.maxTurnsPerSession > 0 && currentSessionTurns >= this.config.maxTurnsPerSession) {
      return {
        ok: false,
        code: 'SESSION_MAX_TURNS',
        message: `本次会话轮次已达上限（${this.config.maxTurnsPerSession} 轮），请点击「新会话」继续体验。`,
      }
    }

    const needHistory = this.config.chatPerMinPerIp > 0 || this.config.chatPerDayPerIp > 0
    if (!needHistory) return { ok: true }

    const t = this.now()
    const dayCutoff = t - ONE_DAY_MS
    const minCutoff = t - ONE_MINUTE_MS
    const existing = this.chatHistoryByIp.get(ip) ?? []
    const recentDay = existing.filter((ts) => ts > dayCutoff)

    if (this.config.chatPerMinPerIp > 0) {
      const recentMin = recentDay.filter((ts) => ts > minCutoff)
      if (recentMin.length >= this.config.chatPerMinPerIp) {
        const retryAfterSec = Math.max(1, Math.ceil((recentMin[0] + ONE_MINUTE_MS - t) / 1000))
        this.chatHistoryByIp.set(ip, recentDay)
        return {
          ok: false,
          code: 'RATE_LIMIT_MINUTE',
          retryAfterSec,
          message: `发送太频繁了，请 ${retryAfterSec} 秒后再试（每分钟上限 ${this.config.chatPerMinPerIp} 次）。`,
        }
      }
    }

    if (this.config.chatPerDayPerIp > 0 && recentDay.length >= this.config.chatPerDayPerIp) {
      const retryAfterSec = Math.max(1, Math.ceil((recentDay[0] + ONE_DAY_MS - t) / 1000))
      this.chatHistoryByIp.set(ip, recentDay)
      return {
        ok: false,
        code: 'RATE_LIMIT_DAY',
        retryAfterSec,
        message: `今日演示额度已用完（每日上限 ${this.config.chatPerDayPerIp} 次），请明天再来体验。`,
      }
    }

    recentDay.push(t)
    this.chatHistoryByIp.set(ip, recentDay)
    this.pruneStaleIps(dayCutoff)
    return { ok: true }
  }

  /** 防止长跑后 chatHistoryByIp 积累过多冷 IP */
  private pruneStaleIps(dayCutoff: number): void {
    if (this.chatHistoryByIp.size < 1000) return
    for (const [ip, list] of this.chatHistoryByIp) {
      if (list.length === 0 || list[list.length - 1] <= dayCutoff) {
        this.chatHistoryByIp.delete(ip)
      }
    }
  }

  getStats(): { totalActive: number; trackedIps: number } {
    return {
      totalActive: this.totalActive,
      trackedIps: this.activeByIp.size,
    }
  }
}
