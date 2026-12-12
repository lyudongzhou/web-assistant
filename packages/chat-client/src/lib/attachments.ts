// 附件读取与格式化工具（零外部依赖，浏览器端文本/结构化文件开箱即用）。
// 大文件 / Excel(.xlsx) / 图片 OCR 等场景可通过宿主传入的 `onFileProcess` 钩子扩展。
import type { ChatAttachment } from '@webassistant/protocol/websocket'

/** 单文件默认最大提取字符数（64 KB） */
export const DEFAULT_MAX_ATTACHMENT_CHARS = 64_000
/** 单次最多附加文件数 */
export const DEFAULT_MAX_ATTACHMENTS = 5
/** 默认接受的文本/结构化表格扩展名 */
export const DEFAULT_ATTACHMENT_ACCEPT = '.csv,.tsv,.json,.txt,.md,.xml,.yaml,.yml,.log'

export type FileProcessor = (file: File) => Promise<ChatAttachment>

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/** 粗判二进制内容（包含 NUL 字节） */
export function looksBinaryText(content: string): boolean {
  const sample = content.slice(0, 2048)
  return sample.includes('\u0000')
}

/**
 * 默认文件解析器：直接读取文本类文件（CSV / JSON / TXT / MD / TSV / XML 等）。
 * 超出 maxChars 自动截断并标记 truncated: true。
 */
export async function readFileAsAttachment(
  file: File,
  options: { maxChars?: number } = {},
): Promise<ChatAttachment> {
  const maxChars = options.maxChars ?? DEFAULT_MAX_ATTACHMENT_CHARS
  const raw = await file.text()
  if (looksBinaryText(raw)) {
    throw new Error(
      `「${file.name}」为二进制文件，默认仅支持 CSV/JSON/TXT/MD 等文本文件；如需 Excel 或图片识别请配置 onFileProcess 钩子。`,
    )
  }
  const truncated = raw.length > maxChars
  return {
    name: file.name,
    mimeType: file.type || undefined,
    size: file.size,
    content: truncated ? raw.slice(0, maxChars) : raw,
    ...(truncated ? { truncated: true } : {}),
  }
}
