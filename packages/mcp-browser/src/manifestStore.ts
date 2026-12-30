// 浏览器侧能力索引与按页切片存储：
// 1. 兼容单文件 manifest.json（当前默认）；
// 2. 预留大站点拆分的 loadPageChunk(tag) 按需懒加载与内存缓存。
import {
  BUILTIN_POLICIES,
  MANIFEST_VERSION,
  type ManifestIndex,
  type ManifestPage,
  type ManifestPageIndex,
  type ManifestPolicy,
  type PageContextSlice,
  type RuntimeManifest,
} from '@webassistant/protocol'

/** 压缩 TS 展开的超长返回值类型：模型调用只需要参数签名，不需要冗长嵌套返回联合类型 */
export function compactSignature(sig?: string): string {
  if (!sig) return '()'
  const arrow = sig.indexOf(' => ')
  if (arrow > 0 && sig.length - arrow > 40) return sig.slice(0, arrow)
  return sig
}

export interface ManifestStoreOptions {
  /** 实时获取已加载的完整 manifest（通常是 () => runtime.manifest） */
  getManifest: () => RuntimeManifest | null
  /** 可选：大站点按页懒加载切片回调（如 fetch(`/wc/pages/${tag}.json`)） */
  loadPageChunk?: (tag: string) => Promise<PageContextSlice | null>
}

export interface PageSearchHit {
  tag: string
  name: string
  title?: string
  path: string
  description?: string
  exposeNames?: string[]
  score: number
}

export interface ManifestStore {
  getManifestIndex(): ManifestIndex
  getPolicies(): Record<string, ManifestPolicy>
  searchPages(query: string, limit?: number): PageSearchHit[]
  getPageContext(tag: string): Promise<PageContextSlice>
  getPageContextSync(tag: string): PageContextSlice
  getPage(tag: string): ManifestPage | undefined
  clearCache(): void
}

function projectPageToIndex(page: ManifestPage): ManifestPageIndex {
  const activeRules = (page.rules ?? []).filter((r) => !r.disabled)
  const exposeNames = page.exposes?.length
    ? page.exposes.map((m) => m.name)
    : page.exposeNames?.length
      ? page.exposeNames
      : undefined
  const hasRules = activeRules.length > 0 || Boolean(page.hasRules)
  const dataSourceCount = page.dataSources?.length
    ? page.dataSources.length
    : page.dataSourceCount
  return {
    tag: page.tag,
    name: page.name,
    path: page.path,
    ...(page.title ? { title: page.title } : {}),
    ...(page.description ? { description: page.description } : {}),
    ...(page.keywords?.length ? { keywords: page.keywords } : {}),
    ...(page.exampleQueries?.length ? { exampleQueries: page.exampleQueries } : {}),
    ...(page.params?.length ? { params: page.params } : {}),
    ...(page.props?.length ? { props: page.props } : {}),
    ...(page.events?.length ? { events: page.events } : {}),
    ...(exposeNames?.length ? { exposeNames } : {}),
    ...(hasRules ? { hasRules: true } : {}),
    ...(dataSourceCount ? { dataSourceCount } : {}),
  }
}

function pageToSlice(page: ManifestPage): PageContextSlice {
  const exposes = (page.exposes ?? []).map((m) => ({
    name: m.name,
    signature: compactSignature(m.signature),
    ...(m.description ? { description: m.description } : {}),
    ...(m.inputSchema ? { inputSchema: m.inputSchema } : {}),
    ...(m.paramNames?.length ? { paramNames: m.paramNames } : {}),
    ...(m.policies?.length ? { policies: m.policies } : {}),
  }))
  const rules = (page.rules ?? [])
    .filter((r) => !r.disabled)
    .map((r) => ({ name: r.name, instructions: r.instructions }))
  const dataSources = (page.dataSources ?? []).map((ds) => ({
    match: ds.match,
    ...(ds.description ? { description: ds.description } : {}),
    ...(ds.fields ? { fields: ds.fields } : {}),
    ...(ds.primaryKey ? { primaryKey: ds.primaryKey } : {}),
  }))
  return {
    found: true,
    tag: page.tag,
    title: page.title || page.name,
    path: page.path,
    ...(page.description ? { description: page.description } : {}),
    ...(exposes.length ? { exposes } : {}),
    ...(rules.length ? { rules } : {}),
    ...(page.emits?.length ? { emits: page.emits } : {}),
    ...(dataSources.length ? { dataSources } : {}),
  }
}

export function createManifestStore(options: ManifestStoreOptions): ManifestStore {
  const chunkCache = new Map<string, PageContextSlice>()

  function getPage(tag: string): ManifestPage | undefined {
    return options.getManifest()?.pages.find((p) => p.tag === tag)
  }

  function getPolicies(): Record<string, ManifestPolicy> {
    const custom = options.getManifest()?.policies
    return custom ? { ...BUILTIN_POLICIES, ...custom } : { ...BUILTIN_POLICIES }
  }

  function getManifestIndex(): ManifestIndex {
    const manifest = options.getManifest()
    if (!manifest) {
      return { version: MANIFEST_VERSION, pages: [] }
    }
    // 已签名的精简索引 manifest 原样透传，保证服务端按 canonical JSON 验签逐字节一致
    if (manifest._sig) {
      return manifest as unknown as ManifestIndex
    }
    const activeRules = (manifest.rules ?? []).filter((r) => !r.disabled)
    const shell = manifest.shell
      ? {
          ...(manifest.shell.exposes?.length
            ? {
                exposes: manifest.shell.exposes.map((m) => ({
                  ...m,
                  ...(m.signature ? { signature: compactSignature(m.signature) } : {}),
                })),
              }
            : {}),
          ...(manifest.shell.rules?.length
            ? { rules: manifest.shell.rules.filter((r) => !r.disabled) }
            : {}),
        }
      : undefined
    const hasPolicies = Boolean(manifest.policies && Object.keys(manifest.policies).length)
    return {
      version: MANIFEST_VERSION,
      ...(shell && (shell.exposes?.length || shell.rules?.length) ? { shell } : {}),
      ...(hasPolicies ? { policies: manifest.policies } : {}),
      ...(activeRules.length ? { rules: activeRules } : {}),
      pages: manifest.pages.map(projectPageToIndex),
    }
  }

  function searchPages(query: string, limit = 8): PageSearchHit[] {
    const pages = options.getManifest()?.pages ?? []
    const normalized = query.trim().toLowerCase()
    const terms = normalized ? normalized.split(/\s+/).filter(Boolean) : []
    const max = Math.max(1, Math.min(limit, 50))

    if (!terms.length) {
      return pages.slice(0, max).map((p) => {
        const exposeNames = p.exposes?.length
          ? p.exposes.map((m) => m.name)
          : p.exposeNames?.length
            ? p.exposeNames
            : undefined
        return {
          tag: p.tag,
          name: p.name,
          ...(p.title ? { title: p.title } : {}),
          path: p.path,
          ...(p.description ? { description: p.description } : {}),
          ...(exposeNames?.length ? { exposeNames } : {}),
          score: 0,
        }
      })
    }

    const hits: PageSearchHit[] = []
    for (const p of pages) {
      const tag = p.tag.toLowerCase()
      const name = p.name.toLowerCase()
      const title = (p.title ?? '').toLowerCase()
      const desc = (p.description ?? '').toLowerCase()
      const keywords = (p.keywords ?? []).map((k) => k.toLowerCase())
      const examples = (p.exampleQueries ?? []).map((e) => e.toLowerCase())
      const exposeNames = p.exposes?.length
        ? p.exposes.map((m) => m.name)
        : p.exposeNames?.length
          ? p.exposeNames
          : undefined
      const exposes = p.exposes?.length
        ? p.exposes.map((m) => `${m.name} ${m.description ?? ''}`.toLowerCase())
        : (p.exposeNames ?? []).map((n) => n.toLowerCase())

      let score = 0
      for (const term of terms) {
        if (tag === term || name === term || title === term) score += 10
        else if (tag.includes(term) || name.includes(term) || title.includes(term)) score += 5
        if (keywords.some((k) => k.includes(term))) score += 4
        if (examples.some((e) => e.includes(term))) score += 3
        if (desc.includes(term)) score += 2
        if (exposes.some((m) => m.includes(term))) score += 2
      }
      if (score > 0) {
        hits.push({
          tag: p.tag,
          name: p.name,
          ...(p.title ? { title: p.title } : {}),
          path: p.path,
          ...(p.description ? { description: p.description } : {}),
          ...(exposeNames?.length ? { exposeNames } : {}),
          score,
        })
      }
    }

    return hits.sort((a, b) => b.score - a.score).slice(0, max)
  }

  function getPageContextSync(tag: string): PageContextSlice {
    const cached = chunkCache.get(tag)
    if (cached) return cached
    const page = getPage(tag)
    if (page) {
      const slice = pageToSlice(page)
      // 切片模式下（存在 loadPageChunk 且精简索引无 exposes/rules），不可把未加载的空壳写进 chunkCache，
      // 否则后续异步 getPageContext(tag) 会命中空壳缓存而跳过 fetch pages/<tag>.json。
      if (!options.loadPageChunk || page.exposes?.length || page.rules?.length) {
        chunkCache.set(tag, slice)
      }
      return slice
    }
    return {
      found: false,
      tag,
      error: `未找到页面 <${tag}>，请从可用页面清单中选择有效 tag。`,
    }
  }

  async function getPageContext(tag: string): Promise<PageContextSlice> {
    const cached = chunkCache.get(tag)
    if (cached) return cached
    const page = getPage(tag)
    // 若本地 manifest 已含完整方法/规则细节，直接切片返回
    if (page && (page.exposes?.length || page.rules?.length || !options.loadPageChunk)) {
      const slice = pageToSlice(page)
      chunkCache.set(tag, slice)
      return slice
    }
    if (options.loadPageChunk) {
      const loaded = await options.loadPageChunk(tag)
      if (loaded) {
        const normalized: PageContextSlice = { ...loaded, found: true, tag: loaded.tag || tag }
        chunkCache.set(tag, normalized)
        return normalized
      }
    }
    if (page) {
      const slice = pageToSlice(page)
      chunkCache.set(tag, slice)
      return slice
    }
    return {
      found: false,
      tag,
      error: `未找到页面 <${tag}>，请从可用页面清单中选择有效 tag。`,
    }
  }

  return {
    getManifestIndex,
    getPolicies,
    searchPages,
    getPageContext,
    getPageContextSync,
    getPage,
    clearCache() {
      chunkCache.clear()
    },
  }
}
