// 浏览器本地观察缓冲 & wait_for_observation 实现：
// 订阅 runtime 的 page-data 与 page-event，在本地环形队列中缓存。
// wait_for_observation 会先回查已到达的缓存再挂 Promise 等待 ——
// 彻底消灭「数据比 wait 早到 100ms 导致干等超时」的经典竞态。
import type {
  ObservationMatch,
  PageDataSnapshot,
  PageEmit,
  PageObservation,
} from '@webassistant/protocol'
import type { Runtime } from '@webassistant/wc-runtime-core'

export type ObservationWaitResult =
  | { status: 'completed'; observations: PageObservation[] }
  | { status: 'failed'; error: string }
  | { status: 'timed_out'; timeoutMs: number }

export interface ObservationBufferOptions {
  /** 环形缓冲上限（缺省 40 条） */
  maxItems?: number
}

export interface ObservationBuffer {
  record(obs: PageObservation): void
  waitForObservation(match: ObservationMatch, timeoutMs?: number): Promise<ObservationWaitResult>
  getRecent(): readonly PageObservation[]
  /** 返回压缩去重后的近期观察（page.data 按 (source, page) 只留最新 + 最近 8 条 emit） */
  getCompactRecent(limit?: number): PageObservation[]
  clear(): void
  dispose(): void
}

interface Waiter {
  match: ObservationMatch
  timer: ReturnType<typeof setTimeout>
  resolve: (result: ObservationWaitResult) => void
}

const DEFAULT_MAX_ITEMS = 40
const DEFAULT_WAIT_TIMEOUT_MS = 8_000

export function matchesObservation(obs: PageObservation, match: ObservationMatch): boolean {
  if (match.page && obs.page !== match.page) return false
  if (obs.type === 'page.data') {
    if (match.event) return false
    if (match.source && obs.source !== match.source) return false
    if (match.contains) {
      const text = safeStringify(obs.data).toLowerCase()
      if (!text.includes(match.contains.toLowerCase())) return false
    }
    return true
  }
  if (obs.type === 'page.emit') {
    if (match.source) return false
    if (match.event && obs.event !== match.event) return false
    if (match.contains) {
      const text = safeStringify(obs.payload).toLowerCase()
      if (!text.includes(match.contains.toLowerCase())) return false
    }
    return true
  }
  return false
}

function safeStringify(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value) ?? ''
  } catch {
    return String(value)
  }
}

export function createObservationBuffer(
  runtime: Pick<Runtime, 'on'>,
  options: ObservationBufferOptions = {},
): ObservationBuffer {
  const maxItems = options.maxItems ?? DEFAULT_MAX_ITEMS
  const buffer: PageObservation[] = []
  const waiters = new Set<Waiter>()
  let disposed = false

  function record(obs: PageObservation): void {
    if (disposed) return
    buffer.push(obs)
    if (buffer.length > maxItems) {
      buffer.splice(0, buffer.length - maxItems)
    }
    for (const waiter of [...waiters]) {
      if (matchesObservation(obs, waiter.match)) {
        clearTimeout(waiter.timer)
        waiters.delete(waiter)
        waiter.resolve({ status: 'completed', observations: [obs] })
      }
    }
  }

  const offData = runtime.on('page-data', (snapshot) => {
    const obs: PageDataSnapshot = {
      type: 'page.data',
      ...(snapshot.page ? { page: snapshot.page } : {}),
      source: snapshot.source,
      data: snapshot.data,
      truncated: snapshot.truncated,
      at: snapshot.at,
    }
    record(obs)
  })

  const offEvent = runtime.on('page-event', (payload) => {
    const obs: PageEmit = {
      type: 'page.emit',
      page: payload.tag,
      event: payload.event,
      payload: payload.payload,
      emittedAt: Date.now(),
    }
    record(obs)
  })

  function waitForObservation(
    match: ObservationMatch,
    timeoutMs = DEFAULT_WAIT_TIMEOUT_MS,
  ): Promise<ObservationWaitResult> {
    if (disposed) return Promise.resolve({ status: 'failed', error: 'disposed' })
    const existing = buffer.filter((obs) => matchesObservation(obs, match))
    if (existing.length) {
      return Promise.resolve({ status: 'completed', observations: existing })
    }
    const clampedTimeout = Math.max(1, timeoutMs)
    return new Promise((resolve) => {
      const waiter: Waiter = {
        match,
        timer: setTimeout(() => {
          waiters.delete(waiter)
          resolve({ status: 'timed_out', timeoutMs: clampedTimeout })
        }, clampedTimeout),
        resolve,
      }
      waiters.add(waiter)
    })
  }

  function getCompactRecent(limit = 20): PageObservation[] {
    const slice = buffer.slice(-limit)
    const latestData = new Map<string, PageObservation>()
    const recentEmits: PageObservation[] = []
    for (const obs of slice) {
      if (obs.type === 'page.data') {
        latestData.set(`${obs.source}::${obs.page ?? ''}`, obs)
      } else {
        recentEmits.push(obs)
      }
    }
    return [...latestData.values(), ...recentEmits.slice(-8)]
  }

  return {
    record,
    waitForObservation,
    getRecent: () => buffer,
    getCompactRecent,
    clear() {
      buffer.length = 0
    },
    dispose() {
      if (disposed) return
      disposed = true
      offData()
      offEvent()
      for (const waiter of waiters) {
        clearTimeout(waiter.timer)
        waiter.resolve({ status: 'failed', error: 'disposed' })
      }
      waiters.clear()
    },
  }
}
