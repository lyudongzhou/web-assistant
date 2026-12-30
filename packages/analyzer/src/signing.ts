// Ed25519 构建期签名工具（Node 原生 node:crypto，零外部依赖）：
// - 密钥生成仅由手动命令 `wc-analyze keygen` 触发，绝不在构建时自动生成；
// - 构建时读取私钥文件（WA_SIGN_PRIVATE_KEY_PATH 或 --sign-key）与密钥标识（WA_SIGN_KID），
//   对 manifest.json 与每个 pages/<tag>.json 独立签名，并在切片中绑定 manifestHash 防止跨站混拼。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  canonicalizeJson,
  formatSignatureEnvelope,
  parseSignatureEnvelope,
  type PageContextSlice,
  type RuntimeManifest,
} from '@webassistant/protocol'

export interface GeneratedKeyPair {
  kid: string
  privateKeyPem: string
  publicKeyPem: string
  /** 去掉头尾换行后的单行 Base64 SPKI 公钥，可直接填进 MANIFEST_PUBLIC_KEYS 环境变量 */
  publicKeyBase64: string
}

export interface SignArtifactOptions {
  /** Ed25519 私钥 PEM 文本，或私钥文件路径 */
  privateKey: string
  /** 密钥标识（如 vps-prod / dev-mac），用于服务端多公钥表按 kid 查找 */
  kid: string
}

export function generateEd25519KeyPair(kid = 'vps-prod'): GeneratedKeyPair {
  const cleanKid = kid.trim() || 'vps-prod'
  if (cleanKid.includes(':')) {
    throw new Error(`非法的 kid「${cleanKid}」：不能包含冒号`)
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
  const publicKeyBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  return { kid: cleanKid, privateKeyPem, publicKeyPem, publicKeyBase64 }
}

/** 支持直接传 PEM 文本或私钥文件路径 */
export function loadPrivateKeyObject(privateKeyOrPath: string): crypto.KeyObject {
  const raw = privateKeyOrPath.trim()
  const pem = raw.includes('BEGIN PRIVATE KEY')
    ? raw
    : fs.readFileSync(path.resolve(raw), 'utf-8')
  return crypto.createPrivateKey(pem)
}

/** 将公钥 PEM 或裸 SPKI Base64 还原为 KeyObject */
export function loadPublicKeyObject(publicKeyOrBase64: string): crypto.KeyObject {
  const raw = publicKeyOrBase64.trim()
  if (raw.includes('BEGIN PUBLIC KEY')) {
    return crypto.createPublicKey(raw)
  }
  const der = Buffer.from(raw, 'base64')
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' })
}

/** 计算规范化 JSON 的 SHA-256 十六进制摘要（自动剔除顶层 _sig） */
export function hashCanonicalJson(payload: unknown): string {
  const canonical = canonicalizeJson(payload, true)
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex')
}

/** 对单个对象（manifest.json 或单页切片）生成 Ed25519 签名信封 */
export function signJsonArtifact(
  payload: unknown,
  keyObject: crypto.KeyObject,
  kid: string,
): string {
  const canonical = canonicalizeJson(payload, true)
  const sig = crypto.sign(null, Buffer.from(canonical, 'utf8'), keyObject).toString('base64')
  return formatSignatureEnvelope(kid, sig)
}

/** 用多公钥表（kid -> PEM 或 SPKI Base64）核验单个对象签名 */
export function verifyJsonArtifact(
  payload: Record<string, unknown>,
  publicKeys: Record<string, string>,
): { ok: true; kid: string } | { ok: false; reason: string } {
  const parsed = parseSignatureEnvelope(payload._sig)
  if (!parsed) {
    return { ok: false, reason: '缺少有效的 _sig 签名信封' }
  }
  const pubRaw = publicKeys[parsed.kid]
  if (!pubRaw) {
    return { ok: false, reason: `未配置 kid="${parsed.kid}" 对应的公钥` }
  }
  try {
    const keyObj = loadPublicKeyObject(pubRaw)
    const canonical = canonicalizeJson(payload, true)
    const ok = crypto.verify(
      null,
      Buffer.from(canonical, 'utf8'),
      keyObj,
      Buffer.from(parsed.value, 'base64'),
    )
    return ok ? { ok: true, kid: parsed.kid } : { ok: false, reason: 'Ed25519 签名校验不通过' }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

export interface SignedManifestDirResult {
  manifestPath: string
  manifestHash: string
  kid: string
  signedChunks: number
}

/**
 * 对磁盘上已生成的 manifest.json 与 pages/*.json 逐个签名（不重跑静态/AI 分析）：
 * 1. 给 manifest.json 写入 `_sig` 并计算 `manifestHash`；
 * 2. 给每个 `<chunkDir>/<tag>.json` 写入 `manifestHash` 与 `_sig`。
 */
export function signManifestDirectory(
  manifestPath: string,
  options: SignArtifactOptions,
): SignedManifestDirResult {
  const absManifestPath = path.resolve(manifestPath)
  const keyObj = loadPrivateKeyObject(options.privateKey)
  const kid = options.kid.trim() || 'default'

  const manifest = JSON.parse(fs.readFileSync(absManifestPath, 'utf-8')) as RuntimeManifest
  const manifestHash = hashCanonicalJson(manifest)
  const signedManifest: RuntimeManifest = {
    ...manifest,
    _sig: signJsonArtifact(manifest, keyObj, kid),
  }
  fs.writeFileSync(absManifestPath, `${JSON.stringify(signedManifest, null, 2)}\n`)

  let signedChunks = 0
  if (manifest.chunkDir) {
    const chunkDirPath = path.join(path.dirname(absManifestPath), manifest.chunkDir)
    if (fs.existsSync(chunkDirPath)) {
      for (const entry of fs.readdirSync(chunkDirPath)) {
        if (!entry.endsWith('.json')) continue
        const chunkFile = path.join(chunkDirPath, entry)
        const slice = JSON.parse(fs.readFileSync(chunkFile, 'utf-8')) as PageContextSlice
        const withHash: PageContextSlice = { ...slice, manifestHash }
        const signedSlice: PageContextSlice = {
          ...withHash,
          _sig: signJsonArtifact(withHash, keyObj, kid),
        }
        fs.writeFileSync(chunkFile, `${JSON.stringify(signedSlice, null, 2)}\n`)
        signedChunks += 1
      }
    }
  }

  return {
    manifestPath: absManifestPath,
    manifestHash,
    kid,
    signedChunks,
  }
}
