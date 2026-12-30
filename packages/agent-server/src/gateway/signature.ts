// 公网信任层：Ed25519 多公钥验签器（支持服务器构建与本地构建等多套 kid 公钥共存）。
//
// 环境变量配置：
// - `MANIFEST_PUBLIC_KEYS`：JSON 对象 `{"vps-prod":"<spkiBase64>","dev-mac":"<spkiBase64>"}`
//   或逗号分隔 `vps-prod=<spkiBase64>,dev-mac=<spkiBase64>`
// - `MANIFEST_PUBLIC_KEY`：单公钥简写（自动挂到 kid="default"）
//
// 未配置任何公钥时，`enabled === false`（开发期/无密钥演示模式直接放行）。
import crypto from 'node:crypto'
import { canonicalizeJson, parseSignatureEnvelope } from '@webassistant/protocol'

export type VerifyResult =
  | { ok: true; kid?: string; manifestHash?: string }
  | { ok: false; code: string; message: string }

function parsePublicKeyObject(raw: string): crypto.KeyObject {
  const trimmed = raw.trim()
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    return crypto.createPublicKey(trimmed)
  }
  const der = Buffer.from(trimmed, 'base64')
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' })
}

export function parsePublicKeysEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const out: Record<string, string> = {}
  const rawMulti = env.MANIFEST_PUBLIC_KEYS?.trim()
  if (rawMulti) {
    if (rawMulti.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawMulti) as Record<string, unknown>
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) out[k.trim()] = v.trim()
        }
      } catch {
        // 解析失败时降级为逗号格式尝试
      }
    }
    if (!Object.keys(out).length) {
      for (const pair of rawMulti.split(',')) {
        const eq = pair.indexOf('=')
        if (eq > 0) {
          const kid = pair.slice(0, eq).trim()
          const val = pair.slice(eq + 1).trim()
          if (kid && val) out[kid] = val
        }
      }
    }
  }
  const rawSingle = env.MANIFEST_PUBLIC_KEY?.trim()
  if (rawSingle && !out.default) {
    out.default = rawSingle
  }
  return out
}

export function computeCanonicalSha256(payload: unknown): string {
  const canonical = canonicalizeJson(payload, true)
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex')
}

export class ManifestSignatureVerifier {
  private readonly keys = new Map<string, crypto.KeyObject>()

  constructor(publicKeys: Record<string, string> = parsePublicKeysEnv()) {
    for (const [kid, raw] of Object.entries(publicKeys)) {
      try {
        this.keys.set(kid, parsePublicKeyObject(raw))
      } catch {
        // 忽略非法公钥条目，避免阻塞服务启动
      }
    }
  }

  get enabled(): boolean {
    return this.keys.size > 0
  }

  get kids(): string[] {
    return [...this.keys.keys()]
  }

  verifyPayload(payload: unknown): VerifyResult {
    if (!this.enabled) return { ok: true }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, code: 'INVALID_SIGNATURE', message: '待验签对象非法。' }
    }
    const record = payload as Record<string, unknown>
    const parsed = parseSignatureEnvelope(record._sig)
    if (!parsed) {
      return {
        ok: false,
        code: 'MISSING_SIGNATURE',
        message: '缺少有效的 Ed25519 签名（_sig），公网模式拒绝未签名清单。',
      }
    }
    const keyObj = this.keys.get(parsed.kid)
    if (!keyObj) {
      return {
        ok: false,
        code: 'UNKNOWN_SIGNING_KEY',
        message: `未知的签名密钥标识（kid="${parsed.kid}"）。`,
      }
    }
    try {
      const canonical = canonicalizeJson(record, true)
      const ok = crypto.verify(
        null,
        Buffer.from(canonical, 'utf8'),
        keyObj,
        Buffer.from(parsed.value, 'base64'),
      )
      if (!ok) {
        return {
          ok: false,
          code: 'INVALID_SIGNATURE',
          message: 'Ed25519 签名核验失败：清单可能已被篡改。',
        }
      }
      const manifestHash = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex')
      return { ok: true, kid: parsed.kid, manifestHash }
    } catch {
      return {
        ok: false,
        code: 'INVALID_SIGNATURE',
        message: 'Ed25519 签名格式无效。',
      }
    }
  }

  verifyManifestIndex(index: unknown): VerifyResult {
    return this.verifyPayload(index)
  }

  verifyPageSlice(slice: unknown, expectedManifestHash?: string): VerifyResult {
    if (!this.enabled) return { ok: true }
    const res = this.verifyPayload(slice)
    if (!res.ok) return res
    if (expectedManifestHash) {
      const actualHash = (slice as { manifestHash?: unknown }).manifestHash
      if (actualHash !== expectedManifestHash) {
        return {
          ok: false,
          code: 'SLICE_MANIFEST_MISMATCH',
          message: '页面切片与当前会话的 manifestHash 不一致，已拒绝注入。',
        }
      }
    }
    return res
  }
}
