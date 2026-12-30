// 构建期签名与运行时验签共享的纯契约工具（零运行时依赖，Node 与浏览器通用）。
//
// 签名信封格式：`ed25519:<kid>:<base64>`
// - `kid`：密钥标识（如 `vps-prod` / `dev-mac`），允许服务端通过 MANIFEST_PUBLIC_KEYS 同时信任多把公钥。
// - canonicalizeJson：递归按 key 排序并自动剔除顶层 `_sig`，确保构建期签名与运行时验签逐字节一致。

export interface ParsedSignature {
  alg: 'ed25519'
  kid: string
  value: string
}

export const SIGNATURE_FIELD = '_sig' as const

export function formatSignatureEnvelope(kid: string, base64Value: string): string {
  const cleanKid = kid.trim()
  if (!cleanKid || cleanKid.includes(':')) {
    throw new Error(`非法的签名 kid「${kid}」：不能为空且不能包含冒号`)
  }
  return `ed25519:${cleanKid}:${base64Value}`
}

export function parseSignatureEnvelope(raw: unknown): ParsedSignature | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('ed25519:')) return null
  const rest = trimmed.slice('ed25519:'.length)
  const sep = rest.indexOf(':')
  if (sep <= 0) return null
  const kid = rest.slice(0, sep).trim()
  const value = rest.slice(sep + 1).trim()
  if (!kid || !value) return null
  return { alg: 'ed25519', kid, value }
}

/**
 * 生成用于签名的规范化 JSON 字符串：
 * - 顶层自动剔除 `_sig` 字段；
 * - 所有嵌套对象按 key 字典序排序，跳过值为 `undefined` 的属性；
 * - 数组保持原有顺序。
 */
export function canonicalizeJson(value: unknown, stripRootSig = true): string {
  return serializeCanonical(value, stripRootSig)
}

function serializeCanonical(value: unknown, isRoot: boolean): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) {
    return `[${value.map((item) => serializeCanonical(item, false)).join(',')}]`
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
    .filter((k) => {
      if (isRoot && k === SIGNATURE_FIELD) return false
      return record[k] !== undefined
    })
    .sort()
  const parts = keys.map((k) => `${JSON.stringify(k)}:${serializeCanonical(record[k], false)}`)
  return `{${parts.join(',')}}`
}
