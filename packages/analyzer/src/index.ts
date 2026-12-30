#!/usr/bin/env node
// CLI 入口：analyzer --config <wc.pages.json> [--out <manifest.json>] [--tsconfig <tsconfig.json>] [--ai-cache <file>] [--no-ai]
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { MANIFEST_FILE } from '@webassistant/protocol'
import { analyze, writeManifestArtifacts } from './analyze.js'
import { generateEd25519KeyPair, signManifestDirectory } from './signing.js'

interface Args {
  subcommand?: 'keygen' | 'sign'
  config?: string
  out?: string
  manifest?: string
  aiCache?: string
  tsconfig?: string
  envFile?: string
  signKey?: string
  signKid?: string
  noAi: boolean
  inline: boolean
}

function parseArgs(argv: string[]): Args {
  const args: Args = { noAi: false, inline: false }
  let start = 0
  if (argv[0] === 'keygen' || argv[0] === 'sign') {
    args.subcommand = argv[0]
    start = 1
  }
  for (let i = start; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--config' || arg === '-c') args.config = argv[++i]
    else if (arg === '--out' || arg === '-o') args.out = argv[++i]
    else if (arg === '--manifest' || arg === '-m') args.manifest = argv[++i]
    else if (arg === '--ai-cache') args.aiCache = argv[++i]
    else if (arg === '--tsconfig') args.tsconfig = argv[++i]
    else if (arg === '--env-file') args.envFile = argv[++i]
    else if (arg === '--sign-key') args.signKey = argv[++i]
    else if (arg === '--sign-kid' || arg === '--kid') args.signKid = argv[++i]
    else if (arg === '--no-ai') args.noAi = true
    else if (arg === '--inline') args.inline = true
  }
  return args
}

function runKeygen(args: Args): void {
  const kid = (args.signKid || 'vps-prod').trim()
  const outDir = path.resolve(process.cwd(), args.out || './wa-keys')
  fs.mkdirSync(outDir, { recursive: true })
  const pair = generateEd25519KeyPair(kid)
  const privFile = path.join(outDir, `${kid}.private.pem`)
  const pubFile = path.join(outDir, `${kid}.public.pem`)
  fs.writeFileSync(privFile, pair.privateKeyPem, { mode: 0o600 })
  fs.writeFileSync(pubFile, pair.publicKeyPem, { mode: 0o644 })
  console.log(`✓ 已生成 Ed25519 密钥对（kid=${pair.kid}）：`)
  console.log(`  私钥（妥善保管，切勿提交到 Git，权限 0600）：${privFile}`)
  console.log(`  公钥：${pubFile}`)
  console.log('')
  console.log('构建环境 .env 配置（不要加 VITE_ 前缀）：')
  console.log(`  WA_SIGN_KID=${pair.kid}`)
  console.log(`  WA_SIGN_PRIVATE_KEY_PATH=${privFile}`)
  console.log('')
  console.log('agent-server 环境变量配置（支持多个 kid）：')
  console.log(`  MANIFEST_PUBLIC_KEYS='${JSON.stringify({ [pair.kid]: pair.publicKeyBase64 })}'`)
}

function runSign(args: Args): void {
  const envFiles = args.envFile
    ? [path.resolve(process.cwd(), args.envFile)]
    : [path.resolve(process.cwd(), '.env.local'), path.resolve(process.cwd(), '.env')]
  for (const envFile of envFiles) {
    if (fs.existsSync(envFile)) dotenv.config({ path: envFile })
  }
  const manifestPath = path.resolve(
    process.cwd(),
    args.manifest || args.out || `public/wc/${MANIFEST_FILE}`,
  )
  const signKey = args.signKey || process.env.WA_SIGN_PRIVATE_KEY_PATH || process.env.WA_SIGN_PRIVATE_KEY
  const signKid = args.signKid || process.env.WA_SIGN_KID || 'default'
  if (!signKey) {
    console.error('❌ 缺少私钥路径：请传 --sign-key <pemPath> 或在 .env 中设置 WA_SIGN_PRIVATE_KEY_PATH')
    process.exit(1)
  }
  if (!fs.existsSync(manifestPath)) {
    console.error(`❌ 找不到 manifest 文件：${manifestPath}`)
    process.exit(1)
  }
  const res = signManifestDirectory(manifestPath, { privateKey: signKey, kid: signKid })
  console.log(
    `✓ 已完成 Ed25519 签名（kid=${res.kid}，manifestHash=${res.manifestHash.slice(0, 12)}…，共签名 ${res.signedChunks + 1} 个文件）`,
  )
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.subcommand === 'keygen') {
    runKeygen(args)
    return
  }
  if (args.subcommand === 'sign') {
    runSign(args)
    return
  }

  const configPath = path.resolve(process.cwd(), args.config ?? process.env.WC_PAGES ?? '')
  if (!args.config && !process.env.WC_PAGES) {
    console.error(
      '用法：\n' +
        '  wc-analyze --config <wc.pages.json> [--out <manifest.json>] [--sign-key <pemPath>] [--sign-kid <kid>] [--no-ai] [--inline]\n' +
        '  wc-analyze keygen [--kid <vps-prod>] [--out <dir>]\n' +
        '  wc-analyze sign --manifest <manifest.json> [--sign-key <pemPath>] [--sign-kid <kid>]',
    )
    process.exit(1)
  }
  if (!fs.existsSync(configPath)) {
    console.error(`找不到配置文件：${configPath}`)
    process.exit(1)
  }

  const outPath = args.out
    ? path.resolve(process.cwd(), args.out)
    : path.join(path.dirname(configPath), MANIFEST_FILE)

  const projectRoot = path.dirname(configPath)
  const envFiles = args.envFile
    ? [path.resolve(process.cwd(), args.envFile)]
    : [path.join(projectRoot, '.env.local'), path.join(projectRoot, '.env')]
  // 先加载 .env.local，再加载 .env；dotenv 默认不覆盖已有环境变量，
  // 因此 .env.local 优先于 .env，已有的 process.env 仍具有最高优先级。
  for (const envFile of envFiles) {
    if (fs.existsSync(envFile)) dotenv.config({ path: envFile })
  }
  const loadedEnvFiles = envFiles.filter((file) => fs.existsSync(file))

  const aiCacheFile = args.aiCache
    ? path.resolve(process.cwd(), args.aiCache)
    : path.join(projectRoot, '.analyze-cache.json')

  const manifest = await analyze({
    configPath,
    outPath,
    noAi: args.noAi,
    tsconfigPath: args.tsconfig ? path.resolve(process.cwd(), args.tsconfig) : undefined,
    aiCacheFile,
  })
  const written = writeManifestArtifacts(manifest, outPath, { inline: args.inline })

  // 构建期可选签名：仅在显式配置了私钥路径时执行，未配置则静默跳过，不阻断本地开发
  const signKey = args.signKey || process.env.WA_SIGN_PRIVATE_KEY_PATH || process.env.WA_SIGN_PRIVATE_KEY
  const signKid = args.signKid || process.env.WA_SIGN_KID || 'default'
  const signedInfo = signKey
    ? signManifestDirectory(outPath, { privateKey: signKey, kid: signKid })
    : null

  const modeLabel = args.inline
    ? '单文件内联（--inline）'
    : `按页切片（${written.chunkFiles.length} 个切片 → ${written.chunkDirPath}）`
  console.log(`✓ 生成 ${outPath}（manifest v${manifest.version}，${manifest.pages.length} 个页面，${manifest.rules?.length ?? 0} 条规则，模式：${modeLabel}）`)
  if (signedInfo) {
    console.log(
      `  Ed25519 签名：kid=${signedInfo.kid}，manifestHash=${signedInfo.manifestHash.slice(0, 12)}…（共 ${signedInfo.signedChunks + 1} 个文件）`,
    )
  }
  console.log(`  AI 缓存：${aiCacheFile}`)
  console.log(
    `  AI 环境：${loadedEnvFiles.length ? loadedEnvFiles.join(', ') : '未找到宿主 .env，使用进程环境'}`,
  )
  for (const [framework, container] of Object.entries(manifest.containers)) {
    console.log(`  容器 [${framework}] <${container.tagName}> → ${container.bundle}`)
  }
  for (const rule of manifest.rules ?? []) {
    console.log(`  - 规则 [${rule.name}]${rule.disabled ? '（已禁用）' : ''} ${rule.instructions.split('\n')[0].slice(0, 60)}`)
  }
  if (manifest.shell?.exposes?.length) {
    console.log(
      `  - Shell MCP 全局方法: ${manifest.shell.exposes.map((m) => m.name).join(', ')}`,
    )
  }
  for (const page of manifest.pages) {
    console.log(`  - <${page.tag}> ${page.title ?? ''}（${page.path}）→ ${page.bundle ?? '(host)'}`)
    console.log(`      keywords: ${page.keywords?.join(', ') || '(无)'}`)
    console.log(
      `      props: ${page.props?.map((p) => p.name).join(', ') || '(无)'}` +
        `  events: ${page.events?.join(', ') || '(无)'}`,
    )
    console.log(
      `      exposes: ${page.exposes?.map((m) => `${m.name}${m.signature ?? ''}`).join(' | ') || '(无)'}` +
        `  emits: ${page.emits?.map((e) => `${e.name}${e.payloadType ? `<${e.payloadType}>` : ''}`).join(' | ') || '(无)'}`,
    )
    if (page.rules?.length) {
      console.log(`      页面规则: ${page.rules.map((r) => r.name).join(', ')}`)
    }
  }
}

await main()
