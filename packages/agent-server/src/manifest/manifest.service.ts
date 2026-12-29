import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Agent, fetch as undiciFetch, type Response } from 'undici'
import type {
  AgentSession,
  ManifestIndex,
  ManifestPage,
  ManifestPolicy,
  ManifestRule,
  PageObservation,
  RuntimeManifest,
  WelcomeCapability,
  WelcomePayload,
} from '@webassistant/protocol'
import { PLAN_HINT } from '../agent/mode.js'

const moduleDir = path.dirname(fileURLToPath(import.meta.url))

/**
 * 远程 manifest 来源（如 http://localhost:5778/wc/manifest.json）；配置后优先于 MANIFEST_PATH。
 *
 * ⚠️ 必须**懒读**：`--manifest-url` 是 `main.ts` 的 `applyCliArgs()` 写进 process.env 的，而它发生在
 * 模块求值**之后** —— 顶层 `const MANIFEST_URL = process.env.MANIFEST_URL` 会把 dotenv 的值快照下来，
 * 让命令行参数静默失效（启动日志却是运行时读的 → 打印你传的 URL、实际加载 .env 的地址，极难查）。
 */
const manifestUrl = (): string => process.env.MANIFEST_URL || ''

/** 远端拉取超时（ms），避免启动时因迟迟无响应而挂死 */
const FETCH_TIMEOUT_MS = Number(process.env.MANIFEST_FETCH_TIMEOUT_MS || 8_000)

/** 远程 manifest 刷新/重试间隔（ms）。启动未拉到会按此间隔重试，拉到后也会按此间隔更新。 */
const REFRESH_INTERVAL_MS = Number(process.env.MANIFEST_REFRESH_INTERVAL_MS || 60_000)

/** 内网 manifest 若为自签 HTTPS（如 https://172.16.21.200:19101），
 *  设 MANIFEST_INSECURE_TLS=1 时跳过 TLS 校验（仅影响 manifest 拉取，不影响 DeepSeek）。 */
const INSECURE_TLS = process.env.MANIFEST_INSECURE_TLS === '1'

/** 未拉到 manifest 时的空兜底：允许服务先启动，agent 侧暂无可用页面 */
const EMPTY_MANIFEST: RuntimeManifest = { version: 2, containers: {}, pages: [] }

/** 压缩 TS 展开的超长返回值类型：模型调用 call_page_method 只需要参数签名，不需要 700 字的嵌套返回联合类型 */
function compactSignature(sig?: string): string {
  if (!sig) return '()'
  const arrow = sig.indexOf(' => ')
  if (arrow > 0 && sig.length - arrow > 40) return sig.slice(0, arrow)
  return sig
}

type WelcomeSourcePage = Pick<
  ManifestPage,
  'tag' | 'name' | 'title' | 'description' | 'keywords' | 'exampleQueries'
>

type SessionContextState = Pick<
  AgentSession,
  | 'currentPage'
  | 'pageExposedKeys'
  | 'recentObservations'
  | 'modeDecision'
  | 'plan'
  | 'planTurn'
  | 'stepTurn'
  | 'pendingQuestion'
>

type SessionContextWithMcp = SessionContextState &
  Partial<Pick<AgentSession, 'clientMcp' | 'manifestIndex' | 'currentPageSnapshot'>>

@Injectable()
export class ManifestService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ManifestService.name)
  private manifest: RuntimeManifest = EMPTY_MANIFEST
  private manifestPath = ''
  private loadedMtimeMs = -1
  private refreshTimer: null | ReturnType<typeof setInterval> = null

  private isClientMcpOnlyMode(): boolean {
    return process.env.MANIFEST_PATH === 'none'
  }

  async onModuleInit(): Promise<void> {
    if (manifestUrl()) {
      // 远程来源：启动先尝试拉取一次（失败不阻断启动，带空 manifest 起来），
      // 之后按 REFRESH_INTERVAL_MS 定期刷新：未拉到会不断重试，拉到后持续更新。
      await this.tryLoadRemote()
      this.refreshTimer = setInterval(() => {
        void this.tryLoadRemote()
      }, REFRESH_INTERVAL_MS)
    } else if (this.isClientMcpOnlyMode()) {
      this.manifest = EMPTY_MANIFEST
      this.manifestPath = 'none'
      this.logger.log('[manifest] client-mcp 模式：未配置服务端 manifest，将按浏览器会话提供的能力索引运行')
    } else if (!process.env.MANIFEST_PATH && !existsSync(this.resolveManifestPath())) {
      this.manifest = EMPTY_MANIFEST
      this.manifestPath = 'none-missing'
      this.logger.log('[manifest] 未找到默认 manifest，自动进入 client-mcp 模式（按浏览器会话提供能力索引）')
    } else {
      // 本地文件来源：保留原有的启动加载 + mtime 热重载（显式 MANIFEST_PATH 缺失仍严格抛 ENOENT）。
      this.reloadFileIfChanged(true)
    }
  }

  onModuleDestroy(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
    }
  }

  getManifest(): RuntimeManifest {
    // 远程来源在 onModuleInit 已同步拉取完成，之后的读取直接拿缓存；
    // client-mcp 纯浏览器模式跳过磁盘加载；
    // 未显式指定 MANIFEST_PATH 且默认文件不存在时也保持 EMPTY_MANIFEST。
    if (!manifestUrl()) {
      if (this.isClientMcpOnlyMode()) {
        this.manifest = EMPTY_MANIFEST
        return this.manifest
      }
      if (!process.env.MANIFEST_PATH && !existsSync(this.resolveManifestPath())) {
        this.manifest = EMPTY_MANIFEST
        return this.manifest
      }
      this.reloadFileIfChanged()
    }
    return this.manifest
  }

  getManifestVersion(): number {
    return this.getManifest().version
  }

  getPages(): readonly ManifestPage[] {
    return this.getManifest().pages
  }

  getPage(tag: string): ManifestPage | undefined {
    return this.getPages().find((page) => page.tag === tag)
  }

  /** 项目级 agent 规则（随 manifest 下发；一波页面一波规则）。空数组表示该项目未声明规则。 */
  getRules(): readonly ManifestRule[] {
    return this.getManifest().rules ?? []
  }

  /**
   * 连接建立（session.hello）时的欢迎载荷：介绍 agent「能做什么」。
   * - `capabilities`：按 manifest 页面派生（纯数据，零 LLM 成本）
   * - `text`：欢迎语正文，`WELCOME_MESSAGE` 可整段覆盖
   * - `WELCOME_ENABLED=0`：关闭（返回 null）
   * 都在调用时读 process.env，便于运行时/测试按需切换。
   */
  buildWelcome(): WelcomePayload | null {
    return this.buildWelcomeFromPages(this.getPages())
  }

  /** client-mcp 模式：按浏览器握手上传的 ManifestIndex 生成欢迎载荷 */
  buildWelcomeForIndex(index: ManifestIndex): WelcomePayload | null {
    return this.buildWelcomeFromPages(index.pages)
  }

  private buildWelcomeFromPages(pages: readonly WelcomeSourcePage[]): WelcomePayload | null {
    if (process.env.WELCOME_ENABLED === '0') return null
    const capabilities: WelcomeCapability[] = pages.map((page) => {
      const examples = page.exampleQueries?.length
        ? page.exampleQueries.slice(0, 2)
        : page.keywords?.slice(0, 3)
      return {
        tag: page.tag,
        name: page.name,
        ...(page.title ? { title: page.title } : {}),
        ...(page.description ? { description: page.description } : {}),
        ...(examples?.length ? { examples } : {}),
      }
    })
    const override = process.env.WELCOME_MESSAGE?.trim()
    return { text: override || this.buildWelcomeText(capabilities), capabilities }
  }

  /** 欢迎语正文：默认按能力清单生成（无能力时提示未配置） */
  private buildWelcomeText(capabilities: readonly WelcomeCapability[]): string {
    const lines: string[] = [
      '你好，我是本站的智能助手 👋',
      '我可以理解你的需求，直接帮你打开并操作对应的页面。',
    ]
    if (capabilities.length) {
      lines.push('', '目前我能帮你：')
      for (const cap of capabilities) {
        const label = cap.title || cap.name || cap.tag
        const hint = cap.examples?.[0]
        lines.push(`- ${label}${hint ? `（例如：${hint}）` : ''}`)
      }
      lines.push('', '直接说出你想做什么就可以了。')
    } else {
      lines.push('', '当前还没有配置可操作的页面，请联系管理员。')
    }
    return lines.join('\n')
  }

  /**
   * 按 tag 提取单个页面的精简上下文（供 `render` 返回值附带 & `recall_page_context` 工具按需召回）。
   * 彻底解决「跳页竞态」与「disruptive 原地开浮层不跳页导致读不到目标页规则」两个盲区。
   */
  buildPageRecall(tag: string): {
    found: boolean
    tag: string
    title?: string
    path?: string
    description?: string
    exposes?: Array<{ name: string; signature: string; description?: string }>
    rules?: Array<{ name: string; instructions: string }>
    dataSources?: Array<{ match: string; description?: string; fields?: string[]; primaryKey?: string }>
    error?: string
  } {
    const page = this.getPage(tag)
    if (!page) {
      return {
        found: false,
        tag,
        error: `未找到页面 <${tag}>，请从可用页面清单中选择有效 tag。`,
      }
    }
    const exposes = (page.exposes ?? []).map((m) => ({
      name: m.name,
      signature: compactSignature(m.signature),
      ...(m.description ? { description: m.description } : {}),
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
      ...(dataSources.length ? { dataSources } : {}),
    }
  }

  private appendGeneralRules(lines: string[]): void {
    lines.push('', '规则：')
    lines.push('1. 页面参数缺失时，先寻找能通过 props 缩小范围的候选页面。')
    lines.push('2. render 的 ack 是 { status: "done" }，只表示导航请求已被受理，不代表页面或接口已经完成；render 返回值里的 pageContext 已附带目标页的方法签名与专属规则。')
    lines.push('3. 需要事实时等待页面观察结果；请求失败、空结果或超时都不能猜测业务参数。')
    lines.push('4. 只有观察结果明确出现的 id 才能用于后续详情页导航。')
    lines.push('5. 当前页有可调用方法时，优先用 call_page_method 精准操作（不要为了换状态重新 render 整个页面）。')
    lines.push('6. call_page_method 成功时 ack 为 { status: "success", value? }（Promise 会等 resolve；非 Promise 立即返回），可作为后续观察/推理的事实依据；失败为 ok:false + error。')
    lines.push('7. 方法签名里出现的参数必须放进 call_page_method 的 args（按签名顺序），缺失会以 undefined 调用而失败；无参数的方法可省略 args。')
    lines.push('   例：call_page_method({ name: "nextPage" })；call_page_method({ name: "openCreateDialog", args: [{ name: "订单库", host: "10.0.0.9", port: 3306 }] })')
    lines.push('8. 页面方法只用来「打开 / 预填 / 翻页 / 筛选 / 导航」：保存、新增、删除等写后端的动作不在可调用方法里，必须请用户在页面上确认提交；预填后要明确告诉用户「已填好，请确认」。')
    lines.push('9. render 的 params 同时承载两种入参通道：清单里未标注的是路径参数（进 URL 路径），标注为「查询参数」的会下发成 ?key=value；两者都放进同一个 params 对象，不要改用 props 传参数，也不要自己拼 path 或 query 串。')
    lines.push('10. 任务需要多步（跨多个页面 / 多次操作 / 需要汇总对比）或信息不足时，**先给出计划**：调用 propose_plan 拆成 1~8 步。计划模式下一句话的任务不要拆（直接做）；**直接执行模式（见「本轮模式」段）下不要出计划**。')
    lines.push('11. 调用 propose_plan 后本轮立即结束、等用户确认；用户确认前不要操作页面（计划模式下会被拒绝执行）。')
    lines.push('12. 信息不足且无法从页面数据中得到时，用 ask_user 提问（2~5 个选项，一次只问一个）；不要猜测业务参数，也不要用它问"是否继续"这类客套话。')
    lines.push('13. 一轮最多推进计划的 2~3 步：做完就调用 finish_turn 交接进度（done 填已完成的步骤 id），让用户能看到进展并决定是否继续。')
    lines.push('14. 步数快用完时（系统会提前一步提醒）优先调用 finish_turn 收尾，不要开启新的页面操作；整件事做完时用 doneAll=true。')
    lines.push('15. 用户对**当前计划**提修改意见时（见「本轮是计划修改」段）必须调用 revise_plan，并回填**修订后的完整步骤序列**：未改动的步骤原样带回它的 id 与标题（否则会被当成"删掉再加一个"，已完成状态与进度就丢了），新增的步骤不要带 id，要删除的步骤不要出现在 steps 里，改到已完成的步骤时对它传 reopen:true。**不要**因为一句修改意见就换一份新计划（那会清空进度）。')
    lines.push('16. 计划里的每一步「你自己能不能做」由**页面事实**决定：能在「当前页可用方法」清单里找到对应方法 → 直接用 call_page_method 做完（**不要**交接）；动作是写后端的（保存 / 提交 / 删除 / 审批 / 导入导出）、清单里找不到对应方法、或需要人本身才能完成（扫码 / 验证码 / 短信确认 / 线下动作）→ 必须用 handoff_step 把这一步交回用户，instruction 写清"在哪个页面、点什么、做到什么算完成"（目标页不是当前页时先 render 过去）。**不要自己假设用户做完了**，也不要反复硬试；call_page_method 返回权限不足 / 校验失败时同样改用 handoff_step，不要换着参数重试。')
    lines.push('17. 用户点过「我已完成，下一步」（见「用户已完成某个步骤」段）后必须**先校验再往下做**：读页面数据 / 调页面方法 / 重新打开页面看事实，不要凭"他说做完了"就往下一步走。校验**不通过**时**必须**用 handoff_step({ stepId, issue: { reason, expected } }) 把那一步**交回用户重做**（reason 写清哪里不对、expected 写清应该做成什么样）—— **不要**用 finish_turn 交接、也不要只在回复里说一句：那个步骤已经被标成 done 了，不用 issue 交回就会在计划里留下一条"已完成"的假记录，用户也看不到「需你重做」与重做按钮。校验通过再推进后面的步骤，并用 finish_turn 把这一步记进 done。')
    lines.push('18. 跨页规划或在不跳页（如颠覆模式原地开浮层）需要了解其他页面的详细参数签名或专属业务规则时，先调用 recall_page_context({ tag }) 本地秒查，不要凭空猜测业务规则（如赔付金额、必填追问项）。')

    const serverRules = process.env.SERVER_RULES?.trim()
    if (serverRules) {
      lines.push('', '服务端全局规则（来自 SERVER_RULES）：')
      lines.push(serverRules)
    }
  }

  private appendSessionStateSections(lines: string[], session?: SessionContextState): void {
    // 本轮模式与计划门禁状态（由 agent.service 的 decideMode 写入 session）
    const decision = session?.modeDecision
    if (decision) {
      const label = decision.effective === 'plan' ? '计划模式' : '直接执行模式'
      lines.push('', `[本轮模式] ${label}（请求值：${decision.requested}，判定来源：${decision.decidedBy}${decision.reason ? `，理由：${decision.reason}` : ''}）`)
      if (decision.effective === 'plan') {
        const approved = session?.plan?.approvedAt != null && session?.plan?.status !== 'superseded'
        lines.push(
          approved
            ? '  计划已由用户确认 —— 可以按计划操作页面；一轮推进 2~3 步后调用 finish_turn 交接。'
            : `  计划尚未确认 —— render / call_page_method 会被拒绝执行。请先用 propose_plan 给出计划。（${PLAN_HINT}）`,
        )
      } else {
        // act 模式下不要出计划卡：用户显式选了"直接执行"（或启发式判定为单页直做）——
        // 这时再弹一张"要不要开始"的卡是把选择权又塞回给用户。需要多步就直接做、用 finish_turn 交接。
        lines.push('  用户要的是直接执行 —— **不要调用 propose_plan**；直接操作页面，一轮推进不完就用 finish_turn 交接进度。')
      }
    }

    // 本轮的"修改计划"意图（`chat.send.revisePlanId`）：必须在当前计划段之前说清楚
    // 「用户是在改这一份，不是在要一份新的」，否则模型很容易顺手 propose_plan 把进度清掉。
    const planTurn = session?.planTurn
    if (planTurn) {
      lines.push('', `[本轮是计划修改] 用户对当前计划（planId=${planTurn.planId}）提出了修改意见：`)
      lines.push(`  ${planTurn.text}`)
      lines.push(
        '  必须调用 revise_plan 把修改意见落到计划上（不能用 propose_plan 换新计划）：' +
          '回填**修改后的完整步骤序列**，未改动的步骤原样带回它的 id 与标题，' +
          '新增的步骤不要带 id，要删除的步骤不要出现在 steps 里，改到已完成的步骤时对它传 reopen:true。',
      )
    }

    // 当前计划与进度（计划式分轮推进的"锚点"：没有它，下一轮只能靠模型自己回忆做到哪了）
    const plan = session?.plan
    if (plan && plan.status !== 'superseded') {
      const done = plan.steps.filter((step) => step.status === 'done')
      const waiting = plan.steps.filter((step) => step.status === 'waiting-user')
      const pending = plan.steps.filter((step) => step.status === 'pending')
      const version = plan.revision && plan.revision > 1 ? `；已修订 ${plan.revision - 1} 次（当前第 ${plan.revision} 版）` : ''
      lines.push('', `[当前计划 ${plan.id}] ${plan.summary}（状态：${plan.status}${version}）`)
      for (const step of plan.steps) {
        // 三态：完成 / 已交给用户（等他在页面上做） / 待做。人工步骤必须一眼可辨 ——
        // 否则模型会以为它在自己手里，顺手把进度填了或者又去尝试操作页面。
        const mark = step.status === 'done' ? '[x]' : step.status === 'waiting-user' ? '[~]' : '[ ]'
        const handoff =
          step.status === 'waiting-user'
            ? ' ← 已交给用户操作，等他在页面上完成后点「我已完成，下一步」（这一步不要你自己做）'
            : ''
        const issue = step.issue
          ? `（上次没做成：${step.issue.reason}${step.issue.expected ? `；应该做成：${step.issue.expected}` : ''}）`
          : ''
        const instructions = step.status === 'waiting-user' && step.instructions ? `；给他的指引：${step.instructions}` : ''
        lines.push(
          `  ${mark} ${step.id} ${step.title}${step.detail ? `（${step.detail}）` : ''}${issue}${handoff}${instructions}`,
        )
      }
      lines.push(
        done.length === plan.steps.length
          ? '  计划已全部完成。'
          : waiting.length
            ? `  已完成 ${done.length}/${plan.steps.length}；${waiting.map((s) => s.id).join('、')} 正在等用户在页面上完成` +
              '（不要用 finish_turn 把它标成 done，也不要替用户做写后端的动作）。'
            : `  已完成 ${done.length}/${plan.steps.length}；finish_turn 的 done 请填这些步骤 id：${pending.map((s) => s.id).join('、')}`,
      )
    }

    // 人工步骤回执（`chat.send.stepDoneId`）：用户刚说"我做完了"—— 立场必须是"先校验"，
    // 否则模型最容易的做法是直接接着做下一步（那正是用户反馈的"操作错了也没人提示"）。
    const stepTurn = session?.stepTurn
    if (stepTurn) {
      lines.push(
        '',
        `[用户已完成某个步骤] 用户在页面上完成了 ${stepTurn.stepId}「${stepTurn.title}」（他的原话：${stepTurn.text}）。`,
      )
      lines.push(
        '  **先校验再继续**：读页面数据 / 调页面方法 / 重新打开该页看事实，不要凭"他说做完了"就往下一步走。' +
          '校验**不通过** → **必须** handoff_step({ stepId, issue: { reason, expected } }) 交回用户重做：' +
          '这一步已被标成 done，不用 issue 交回就会在计划里留下"已完成"的假记录，用户也看不到「需你重做」。' +
          '**不要**用 finish_turn 交接、也不要只在回复里说一句。' +
          '校验通过 → 继续后面的步骤，并用 finish_turn 把这一步记进 done。',
      )
    }

    // 上一个提问与用户的回答（提问是"回合边界"：回答在下一条用户消息里，必须显式对上）
    const question = session?.pendingQuestion
    if (question) {
      lines.push('', '[最近的提问]')
      lines.push(`  你问了：${question.question}（选项：${question.options.join(' / ')}）`)
      lines.push(
        question.answeredAt
          ? `  用户已回答：${question.answer ?? ''}`
          : '  用户还没回答 —— 等他回答，不要重复提问，也不要猜答案。',
      )
    }
  }

  private appendRecentObservations(lines: string[], recentObservations?: readonly PageObservation[]): void {
    if (!recentObservations || recentObservations.length === 0) return
    // page.data 按 (source, page) 去重，只保留最新快照，避免 active-mcp-tree 等高频快照重复塞满上下文
    const latestData = new Map<string, PageObservation>()
    const recentEmits: PageObservation[] = []
    for (const obs of recentObservations.slice(-20)) {
      if (obs.type === 'page.data') {
        latestData.set(`${obs.source}::${obs.page ?? ''}`, obs)
      } else if (obs.type === 'page.emit') {
        recentEmits.push(obs)
      }
    }
    const compactObs = [...latestData.values(), ...recentEmits.slice(-8)]
    if (compactObs.length === 0) return
    lines.push('', '最近页面观察结果（来自当前 Session）：')
    for (const obs of compactObs) {
      if (obs.type === 'page.data') {
        const dataPreview = JSON.stringify(obs.data).slice(0, 800)
        lines.push(`  [页面数据] 来源：${obs.source}${obs.page ? `（页面：${obs.page}）` : ''} 数据：${dataPreview}`)
      } else if (obs.type === 'page.emit') {
        const payloadPreview = obs.payload !== undefined
          ? ` 载荷：${JSON.stringify(obs.payload).slice(0, 500)}`
          : ''
        lines.push(`  [页面事件] ${obs.event}${payloadPreview}${obs.page ? `（页面：${obs.page}）` : ''}`)
      }
    }
  }

  private appendPoliciesSection(lines: string[], policies?: Record<string, ManifestPolicy>): void {
    const entries = Object.entries(policies ?? {})
    if (!entries.length) return
    lines.push('', '方法执行策略（以下标签会标注在方法名旁，请严格遵守）：')
    for (const [name, def] of entries) {
      lines.push(`- [${name}]（${def.label}）：${def.prompt}`)
    }
  }

  private formatPolicyTag(policies?: string[]): string {
    return policies?.length ? ` [${policies.join(',')}]` : ''
  }

  /** 按会话模式构建 Agent 上下文：client-mcp 会话走浏览器索引 + 快照，其余走服务端 manifest */
  buildAgentContextForSession(session?: SessionContextWithMcp): string {
    if (!session?.clientMcp || !session.manifestIndex) {
      return this.buildAgentContext(session)
    }
    const index = session.manifestIndex
    const activeTag = session.currentPage?.tag ?? session.currentPageSnapshot?.tag
    // ── 前缀区（静态稳定：按角色 → 通用规则 → 全局规则 → 策略字典 → Shell → 精简页面目录，保住 LLM Prefix Prompt Caching）──
    const lines = ['你是一个网页助手，需要根据用户目标选择并操作页面。']
    this.appendGeneralRules(lines)

    const projectRules = (index.rules ?? []).filter((rule) => !rule.disabled)
    if (projectRules.length) {
      lines.push('', '项目规则（来自本项目 manifest，优先于上面的通用规则；冲突时以项目规则为准）：')
      for (const rule of projectRules) lines.push(`- [${rule.name}] ${rule.instructions}`)
    }

    this.appendPoliciesSection(lines, index.policies)

    const shellExposes = index.shell?.exposes ?? []
    const shellRules = (index.shell?.rules ?? []).filter((r) => !r.disabled)
    const shellMethodNames = new Set(shellExposes.map((m) => m.name))
    if (shellExposes.length || shellRules.length) {
      lines.push('', '[全局 Shell MCP 可用方法（任意页面均可直接调用 call_page_method）]')
      for (const m of shellExposes) {
        lines.push(
          `  - ${m.name}${compactSignature(m.signature)}${this.formatPolicyTag(m.policies)}${m.description ? `：${m.description}` : ''}`,
        )
      }
      for (const rule of shellRules) {
        lines.push(`  - [规则:${rule.name}] ${rule.instructions}`)
      }
    }

    lines.push('', '可用页面：')
    for (const page of index.pages) {
      const ruleHint = page.hasRules ? ' [含专属规则，可 recall_page_context]' : ''
      lines.push(`- <${page.tag}> ${page.title || page.name}（${page.path}）${ruleHint}`)
      if (page.description) lines.push(`  功能：${page.description}`)
      if (page.params?.length) {
        const describeParam = (item: (typeof page.params)[number]) =>
          `${item.name}(${item.type})${item.description ? `：${item.description}` : ''}`
        const pathParams = page.params.filter((item) => item.in !== 'query')
        const queryParams = page.params.filter((item) => item.in === 'query')
        if (pathParams.length) lines.push(`  路径参数：${pathParams.map(describeParam).join('、')}`)
        if (queryParams.length) {
          lines.push(
            `  查询参数：${queryParams.map(describeParam).join('、')}` +
              '（放进 render 的 params，会作为 URL query 下发，页面通过 route.query 读取）',
          )
        }
      }
      if (page.exposeNames?.length) {
        lines.push(`  可调用方法：${page.exposeNames.join('、')}`)
      }
    }

    // ── 动态后缀区（随当前页与会话状态变化，放在末尾不破坏前缀缓存）──
    const activeSlice =
      activeTag &&
      session.currentPageSnapshot?.pageContext?.found &&
      session.currentPageSnapshot.pageContext.tag === activeTag
        ? session.currentPageSnapshot.pageContext
        : undefined
    if (activeTag && activeSlice) {
      if (activeSlice.rules?.length) {
        lines.push('', `[当前页 <${activeTag}> 页面规则（只在该页面生效）]`)
        for (const rule of activeSlice.rules) lines.push(`  - [${rule.name}] ${rule.instructions}`)
      }
      if (activeSlice.emits?.length) {
        lines.push(
          '',
          `[当前页 <${activeTag}> 事件（只读观察）] ` +
            activeSlice.emits
              .map((e) => `${e.name}${e.payloadType ? `<${e.payloadType}>` : ''}${e.description ? `（${e.description}）` : ''}`)
              .join('；'),
        )
      }
    }

    this.appendSessionStateSections(lines, session)

    if (activeTag) {
      const runtimeKeys =
        session.pageExposedKeys?.[activeTag] ??
        (session.currentPageSnapshot?.tag === activeTag ? session.currentPageSnapshot.exposedKeys : undefined)
      const sliceMethods = activeSlice?.exposes
      if (runtimeKeys?.length || sliceMethods?.length) {
        const fromSlice = new Map((sliceMethods ?? []).map((m) => [m.name, m]))
        const seen = new Set<string>()
        const order: string[] = []
        for (const k of runtimeKeys ?? []) {
          if (shellMethodNames.has(k) && !fromSlice.has(k)) continue
          order.push(k)
          seen.add(k)
        }
        for (const m of sliceMethods ?? []) if (!seen.has(m.name)) order.push(m.name)
        if (order.length) {
          lines.push('', `[当前页 <${activeTag}> 可用方法]`)
          for (const name of order) {
            const m = fromSlice.get(name)
            lines.push(
              `  - ${name}${compactSignature(m?.signature)}${this.formatPolicyTag(m?.policies)}${m?.description ? `：${m.description}` : ''}`,
            )
          }
          lines.push('  （调用方式：call_page_method({ name: "<方法名>", args: [按上面签名顺序传实参] })；签名带参数的方法必须给 args）')
        }
      }
    }

    const combinedObservations: PageObservation[] = [
      ...(session.currentPageSnapshot?.recentObservations ?? []),
      ...(session.recentObservations ?? []),
    ]
    this.appendRecentObservations(lines, combinedObservations)

    return lines.join('\n')
  }

  buildAgentContext(session?: SessionContextState): string {
    const manifest = this.getManifest()
    const activeTag = session?.currentPage?.tag
    // ── 前缀区（静态稳定：按角色 → 通用规则 → 全局项目规则 → 策略字典 → 静态页面目录排列，最大化命中 LLM Prefix Prompt Caching）──
    const lines = ['你是一个网页助手，需要根据用户目标选择并操作页面。']

    this.appendGeneralRules(lines)

    // 项目规则：随 manifest 下发（wc.pages.json 的 rules 自动收集），优先于上面的通用规则。
    const projectRules = this.getRules().filter((rule) => !rule.disabled)
    if (projectRules.length) {
      lines.push('', '项目规则（来自本项目 manifest，优先于上面的通用规则；冲突时以项目规则为准）：')
      for (const rule of projectRules) lines.push(`- [${rule.name}] ${rule.instructions}`)
    }

    this.appendPoliciesSection(lines, manifest.policies)

    // 全局 Shell Ambient MCP：只注入一次在静态前缀区，任意页面均可直接通过 call_page_method 调用（不随切页破坏缓存）
    const shellExposes = manifest.shell?.exposes ?? []
    const shellRules = (manifest.shell?.rules ?? []).filter((r) => !r.disabled)
    const shellMethodNames = new Set(shellExposes.map((m) => m.name))
    if (shellExposes.length || shellRules.length) {
      lines.push('', '[全局 Shell MCP 可用方法（任意页面均可直接调用 call_page_method）]')
      for (const m of shellExposes) {
        lines.push(
          `  - ${m.name}${compactSignature(m.signature)}${this.formatPolicyTag(m.policies)}${m.description ? `：${m.description}` : ''}`,
        )
      }
      for (const rule of shellRules) {
        lines.push(`  - [规则:${rule.name}] ${rule.instructions}`)
      }
    }

    // 可用页面目录：有 activeTag 时保持完全静态（不含当前页专属规则/详情），切页不会击穿 Prefix Cache
    lines.push('', '可用页面：')
    for (const page of manifest.pages) {
      const activePageRules = (page.rules ?? []).filter((rule) => !rule.disabled)
      const ruleHint = activeTag && activePageRules.length ? ' [含专属规则，可 recall_page_context]' : ''
      lines.push(`- <${page.tag}> ${page.title || page.name}（${page.path}）${ruleHint}`)
      if (page.description) lines.push(`  功能：${page.description}`)
      if (!activeTag && page.keywords?.length) lines.push(`  关键词：${page.keywords.join('、')}`)
      if (page.params?.length) {
        const describeParam = (item: (typeof page.params)[number]) =>
          `${item.name}(${item.type})${item.description ? `：${item.description}` : ''}`
        const pathParams = page.params.filter((item) => item.in !== 'query')
        const queryParams = page.params.filter((item) => item.in === 'query')
        if (pathParams.length) lines.push(`  路径参数：${pathParams.map(describeParam).join('、')}`)
        if (queryParams.length) {
          lines.push(
            `  查询参数：${queryParams.map(describeParam).join('、')}` +
              '（放进 render 的 params，会作为 URL query 下发，页面通过 route.query 读取）',
          )
        }
      }
      if (!activeTag && page.props?.length) {
        lines.push(`  可传 props：${page.props.map((item) => `${item.name}(${item.type})${item.description ? `：${item.description}` : ''}`).join('；')}`)
      }
      if (!activeTag && page.events?.length) lines.push(`  页面事件：${page.events.join('、')}`)
      if (page.exposes?.length) {
        if (!activeTag) {
          lines.push(
            `  可调用方法：${page.exposes
              .map((m) => `${m.name}${compactSignature(m.signature)}${m.description ? `（${m.description}）` : ''}`)
              .join('；')}`,
          )
        } else {
          lines.push(`  可调用方法：${page.exposes.map((m) => m.name).join('、')}`)
        }
      }
      if (!activeTag && page.emits?.length) {
        lines.push(
          `  页面会发出的事件（只读观察，agent 不能主动触发）：${page.emits
            .map((e) => `${e.name}${e.payloadType ? `<${e.payloadType}>` : ''}${e.description ? `（${e.description}）` : ''}`)
            .join('；')}`,
        )
      }
      if (!activeTag && page.dataSources?.length) {
        for (const ds of page.dataSources) {
          const fieldInfo = ds.fields ? ` 字段：${ds.fields.join('、')}` : ''
          const pkInfo = ds.primaryKey ? ` 主键：${ds.primaryKey}` : ''
          lines.push(`  可获取数据：${ds.description || ds.match}${fieldInfo}${pkInfo}`)
        }
      }
      if (!activeTag && activePageRules.length) {
        lines.push('  页面规则（只在该页面生效）：')
        for (const rule of activePageRules) lines.push(`    - [${rule.name}] ${rule.instructions}`)
      }
    }

    // ── 动态后缀区（随当前页与会话状态变化，放在末尾不破坏前缀缓存）──
    if (activeTag) {
      const currentManifestPage = manifest.pages.find((p) => p.tag === activeTag)
      const currentPageRules = (currentManifestPage?.rules ?? []).filter((r) => !r.disabled)
      if (currentPageRules.length) {
        lines.push('', `[当前页 <${activeTag}> 页面规则（只在该页面生效）]`)
        for (const rule of currentPageRules) lines.push(`  - [${rule.name}] ${rule.instructions}`)
      }
      if (currentManifestPage?.emits?.length) {
        lines.push(
          '',
          `[当前页 <${activeTag}> 事件（只读观察）] ` +
            currentManifestPage.emits
              .map((e) => `${e.name}${e.payloadType ? `<${e.payloadType}>` : ''}${e.description ? `（${e.description}）` : ''}`)
              .join('；'),
        )
      }
    }

    this.appendSessionStateSections(lines, session)

    // 当前页 + 最新 expose 能力（运行时维度）
    if (session?.currentPage) {
      const tag = session.currentPage.tag
      const runtimeKeys = session.pageExposedKeys?.[tag]
      const manifestMethods = manifest.pages.find((p) => p.tag === tag)?.exposes
      if (runtimeKeys?.length || manifestMethods?.length) {
        const fromManifest = new Map((manifestMethods ?? []).map((m) => [m.name, m]))
        const seen = new Set<string>()
        // 运行时 keys 优先（反映页面真实暴露面），合并 manifest 描述；已在 [全局 Shell MCP] 声明且未被本页覆写的方法不重复列
        const order: string[] = []
        for (const k of runtimeKeys ?? []) {
          if (shellMethodNames.has(k) && !fromManifest.has(k)) continue
          order.push(k)
          seen.add(k)
        }
        for (const m of manifestMethods ?? []) if (!seen.has(m.name)) order.push(m.name)
        if (order.length) {
          lines.push('', `[当前页 <${tag}> 可用方法]`)
          for (const name of order) {
            const m = fromManifest.get(name)
            lines.push(
              `  - ${name}${compactSignature(m?.signature)}${this.formatPolicyTag(m?.policies)}${m?.description ? `：${m.description}` : ''}`,
            )
          }
          lines.push('  （调用方式：call_page_method({ name: "<方法名>", args: [按上面签名顺序传实参] })；签名带参数的方法必须给 args）')
        }
      }
    }

    this.appendRecentObservations(lines, session?.recentObservations)

    return lines.join('\n')
  }

  /** 远程拉取一次，失败仅告警、不抛出（保证 manifest 拉取失败不会拖垮服务）。 */
  private async tryLoadRemote(): Promise<void> {
    try {
      await this.loadRemote()
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      const empty = this.manifest.pages.length === 0
      this.logger.warn(
        empty
          ? `[manifest] 远程拉取失败：${reason}；${Math.round(REFRESH_INTERVAL_MS / 1000)} 秒后重试`
          : `[manifest] 刷新失败：${reason}；沿用旧版本（${this.manifest.pages.length} 页）`,
      )
    }
  }

  /** 远程拉取一次。成功写入内存缓存；任何一步失败都抛出，由 tryLoadRemote 兜底。 */
  private async loadRemote(): Promise<void> {
    const url = manifestUrl()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    let res: Response
    const dispatcher = INSECURE_TLS
      ? new Agent({ connect: { rejectUnauthorized: false } })
      : undefined
    try {
      res = await undiciFetch(url, { signal: controller.signal, dispatcher })
    } catch (cause) {
      const reason = cause instanceof Error && cause.name === 'AbortError'
        ? `请求超时（>${FETCH_TIMEOUT_MS}ms）`
        : cause instanceof Error ? cause.message : String(cause)
      throw new Error(`manifest 远程拉取失败：${url} —— ${reason}`)
    } finally {
      clearTimeout(timer)
    }
    if (!res.ok) {
      throw new Error(`manifest 远程拉取失败：${url} —— HTTP ${res.status}`)
    }
    try {
      const parsed: unknown = JSON.parse(await res.text())
      this.storeManifest(parsed, url)
    } catch (cause) {
      throw new Error(`manifest 拉取自 ${url} 但解析失败：${(cause as Error).message}`)
    }
  }

  private reloadFileIfChanged(force = false): void {
    const filePath = this.resolveManifestPath()
    let mtimeMs: number
    try {
      mtimeMs = statSync(filePath).mtimeMs
    } catch {
      // 把 ENOENT 变成可操作的提示：相对路径按**当前工作目录**解析，而 `pnpm --filter agent-server`
      // 启动时 cwd 是 packages/agent-server（写仓库根的路径会差一层 demo-app）
      throw new Error(
        `MANIFEST_PATH 指向的文件不存在：${filePath}（cwd=${process.cwd()}）。` +
          '相对路径按当前工作目录解析 —— 用 `pnpm dev:agent`（= --filter agent-server）启动时 cwd 是 ' +
          'packages/agent-server，仓库根的 manifest 应写成 ../demo-app/public/wc/manifest.json，' +
          '或直接给绝对路径；只有装不进去的包才会用 MANIFEST_URL 远程拉取。',
      )
    }
    if (!force && this.manifest && filePath === this.manifestPath && mtimeMs === this.loadedMtimeMs) return

    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
    this.storeManifest(this.hydrateLocalChunks(parsed, filePath), filePath)
    this.loadedMtimeMs = mtimeMs
  }

  /** 本地文件兼容：当 manifest.json 带 chunkDir 时，自动合并同目录 <chunkDir>/<tag>.json 切片 */
  private hydrateLocalChunks(parsed: unknown, manifestFilePath: string): unknown {
    if (!parsed || typeof parsed !== 'object') return parsed
    const candidate = parsed as Partial<RuntimeManifest>
    if (!candidate.chunkDir || !Array.isArray(candidate.pages)) return parsed
    const chunkBaseDir = path.resolve(path.dirname(manifestFilePath), candidate.chunkDir)
    if (!existsSync(chunkBaseDir)) return parsed
    const hydratedPages = candidate.pages.map((page) => {
      if (!page || typeof page !== 'object' || typeof page.tag !== 'string') return page
      if (page.exposes?.length || page.rules?.length || page.dataSources?.length) return page
      const chunkFile = path.join(chunkBaseDir, `${page.tag}.json`)
      if (!existsSync(chunkFile)) return page
      try {
        const slice = JSON.parse(readFileSync(chunkFile, 'utf8')) as {
          exposes?: ManifestPage['exposes']
          rules?: ManifestPage['rules']
          emits?: ManifestPage['emits']
          dataSources?: ManifestPage['dataSources']
        }
        return {
          ...page,
          ...(slice.exposes?.length ? { exposes: slice.exposes } : {}),
          ...(slice.rules?.length ? { rules: slice.rules } : {}),
          ...(slice.emits?.length ? { emits: slice.emits } : {}),
          ...(slice.dataSources?.length ? { dataSources: slice.dataSources } : {}),
        }
      } catch {
        return page
      }
    })
    return { ...candidate, pages: hydratedPages }
  }

  private storeManifest(parsed: unknown, source: string): void {
    this.manifest = this.validateManifest(parsed)
    this.manifestPath = source
    this.logger.debug(
      `manifest loaded from ${source}（version=${this.manifest.version}，pages=${this.manifest.pages.length}）`,
    )
  }

  private resolveManifestPath(): string {
    const configured = process.env.MANIFEST_PATH
    if (configured) {
      // 相对路径按**当前工作目录**解析（与 node 习惯一致）；写错时由 reloadFileIfChanged 给出可读提示
      return path.resolve(process.cwd(), configured)
    }
    return path.resolve(moduleDir, '../../../demo-app/public/wc/manifest.json')
  }

  private validateManifest(value: unknown): RuntimeManifest {
    if (!value || typeof value !== 'object') throw new Error('manifest must be an object')
    const candidate = value as Partial<RuntimeManifest>
    if (candidate.version !== 2) throw new Error(`unsupported manifest version: ${String(candidate.version)}`)
    if (!Array.isArray(candidate.pages) || candidate.pages.length === 0) throw new Error('manifest.pages must not be empty')
    for (const page of candidate.pages) {
      if (!page || typeof page !== 'object' || typeof page.tag !== 'string' || !page.tag) {
        throw new Error('manifest page.tag is required')
      }
      if (typeof page.name !== 'string') {
        throw new Error(`manifest page ${page.tag} requires name`)
      }
      // ⚠️ bundle **不是**必填：只有 WC 批次（用法 A）的页面才经产物编译。
      //    宿主直连批次（用法 B / host）的页面是宿主自己的路由组件，manifest 里没有 bundle
      //    （protocol 的 pages[].bundle 本就是可选）。这里只校验「给了就必须是字符串」。
      //    历史坑：把 bundle 当必填会让 host manifest 在本地文件模式下启动崩、在远端模式下被
      //    tryLoadRemote 吞掉变成空目录（agent 静默失明），见 test/manifest.host.test.ts。
      if (page.bundle !== undefined && typeof page.bundle !== 'string') {
        throw new Error(`manifest page ${page.tag}.bundle must be a string when present`)
      }
    }
    return candidate as RuntimeManifest
  }
}
