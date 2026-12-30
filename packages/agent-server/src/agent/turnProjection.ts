// 对话投影（纯函数，零依赖）：把 runtime 的完整 transcript 投影成「本次模型请求」要用的消息列表。
//
// 为什么需要投影：
//   1. 长驻 agent runtime 的 transcript 随对话线性增长 → 每轮 token 成本无界上升；
//   2. 工具调用与其结果是**成对**的（provider 要求），拦腰截断会产生不合法序列。
//
// 投影只作用于当次 provider 请求（AgentRuntime 的 prepareTurn 语义），
// 不修改 runtime 的 canonical transcript（完整轨迹仍保留，便于调试与日志）。

/** 结构化部件视图：只关心 content 里有什么 tool 部件与文本部件（不 import SDK 内部类型，便于单测）。 */
export interface ProjectablePart {
  type: string
  toolCallId?: string
  text?: string
}

export interface ProjectableMessage {
  role?: string
  content: readonly ProjectablePart[]
}

/** 单次请求投影的消息上限（env `MAX_TURN_MESSAGES` 可覆盖）。 */
export const DEFAULT_MAX_TURN_MESSAGES = 24

const ATTACHED_FILE_BLOCK_RE = /<attached_file\s+name="([^"]+)"[^>]*>[\s\S]*?<\/attached_file>/g

/**
 * 历史附件折叠：只在**最后一条 user 消息（当轮）**保留完整 `<attached_file>` 原文，
 * 之前轮次里的附件正文替换为单行轻量占位符，避免后续每轮对话把几千字 CSV/账单重复扣 Token。
 */
export function stripHistoricalAttachments<T extends ProjectableMessage>(messages: readonly T[]): T[] {
  let lastUserIdx = -1
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      lastUserIdx = i
      break
    }
  }
  if (lastUserIdx <= 0) return [...messages]

  let changed = false
  const projected = messages.map((msg, idx) => {
    if (idx === lastUserIdx || msg.role !== 'user') return msg
    let msgChanged = false
    const nextContent = msg.content.map((part) => {
      if (part.type !== 'text' || typeof part.text !== 'string' || !part.text.includes('<attached_file')) {
        return part
      }
      const stripped = part.text.replace(
        ATTACHED_FILE_BLOCK_RE,
        (_m, name: string) => `[历史附件: ${name}（原文仅在上传当轮可见）]`,
      )
      if (stripped !== part.text) {
        msgChanged = true
        return { ...part, text: stripped }
      }
      return part
    })
    if (!msgChanged) return msg
    changed = true
    return { ...msg, content: nextContent }
  })
  return changed ? projected : [...messages]
}

/**
 * 保留最近 `maxMessages` 条消息，并保证工具调用/结果成对：
 * 若窗口首条含「tool-result 在、对应 tool-call 已被截掉」的孤儿部件，则继续往后推窗口，
 * 直到窗口首条不再出现孤儿部件（至少保留最后一条消息）。
 * 同时自动折叠历史轮次中的附件正文，仅保留当轮附件原文。
 */
export function projectTurnMessages<T extends ProjectableMessage>(
  messages: readonly T[],
  maxMessages: number = DEFAULT_MAX_TURN_MESSAGES,
): T[] {
  const windowed = sliceWithToolPairs(messages, maxMessages)
  return stripHistoricalAttachments(windowed)
}

function sliceWithToolPairs<T extends ProjectableMessage>(
  messages: readonly T[],
  maxMessages: number,
): T[] {
  if (messages.length <= maxMessages) return [...messages]
  const limit = Math.max(1, Math.floor(maxMessages))
  let start = messages.length - limit
  while (start < messages.length - 1) {
    const callIds = new Set<string>()
    for (let i = start; i < messages.length; i += 1) {
      for (const part of messages[i].content) {
        if (part.type === 'tool-call' && part.toolCallId) callIds.add(part.toolCallId)
      }
    }
    const orphan = messages[start].content.some(
      (part) => part.type === 'tool-result' && !!part.toolCallId && !callIds.has(part.toolCallId),
    )
    if (!orphan) break
    start += 1
  }
  return messages.slice(start)
}
