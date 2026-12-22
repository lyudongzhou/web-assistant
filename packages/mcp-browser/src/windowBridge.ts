// 同源 window.postMessage JSON-RPC 桥 & window.__webmcp 只读发现句柄：
// 供 Chrome Side Panel 插件 / Browser Tool / DevTools 调试器安全接入浏览器内 mcp ability。
// 严格校验 event.source === window 与 event.origin === window.location.origin，防止跨域越权。
import type { JsonRpcRequest } from '@webassistant/protocol'
import type { BrowserMcpAbility } from './browserMcp.js'

export const WINDOW_BRIDGE_CHANNEL = 'webmcp-ability-v1'

export interface WindowBridgeTarget {
  location: { origin: string }
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void
  postMessage(message: unknown, targetOrigin: string): void
}

export interface WindowBridgeOptions {
  /** 自定义 window 对象（供单测注入） */
  targetWindow?: WindowBridgeTarget
  /** 自定义通道名（缺省 'webmcp-ability-v1'） */
  channel?: string
}

export interface WindowBridgeHandle {
  readonly channel: string
  listTools: BrowserMcpAbility['listTools']
  listResources: BrowserMcpAbility['listResources']
  getManifestIndex: BrowserMcpAbility['getManifestIndex']
  getCurrentPageSnapshot: BrowserMcpAbility['getCurrentPageSnapshot']
  handleJsonRpc: BrowserMcpAbility['handleJsonRpc']
}

interface BridgeEnvelope {
  channel: string
  direction: 'request' | 'response' | 'notification'
  payload: unknown
}

export function attachWindowBridge(
  mcp: BrowserMcpAbility,
  options: WindowBridgeOptions = {},
): () => void {
  const win =
    options.targetWindow ??
    (typeof window !== 'undefined' ? (window as unknown as WindowBridgeTarget) : undefined)
  if (!win) return () => undefined

  const channel = options.channel ?? WINDOW_BRIDGE_CHANNEL
  const expectedOrigin = win.location.origin

  const handle: WindowBridgeHandle = {
    channel,
    listTools: (projection) => mcp.listTools(projection),
    listResources: () => mcp.listResources(),
    getManifestIndex: () => mcp.getManifestIndex(),
    getCurrentPageSnapshot: () => mcp.getCurrentPageSnapshot(),
    handleJsonRpc: (req) => mcp.handleJsonRpc(req),
  }

  let definedOnWindow = false
  try {
    Object.defineProperty(win, '__webmcp', {
      configurable: true,
      enumerable: false,
      get: () => handle,
    })
    definedOnWindow = true
  } catch {
    // 若宿主页已锁死属性则忽略，仍保留 postMessage 通道
  }

  const onMessage = (event: MessageEvent): void => {
    // 严格同源 + 同窗校验，拒绝任何跨域 iframe 或外部窗口消息
    if (event.source !== win) return
    if (event.origin !== expectedOrigin) return
    const data = event.data as Partial<BridgeEnvelope> | null | undefined
    if (!data || data.channel !== channel || data.direction !== 'request') return
    const request = data.payload as JsonRpcRequest | undefined
    if (!request || typeof request !== 'object') return

    void mcp.handleJsonRpc(request).then((response) => {
      win.postMessage(
        {
          channel,
          direction: 'response',
          payload: response,
        } satisfies BridgeEnvelope,
        expectedOrigin,
      )
    })
  }

  win.addEventListener('message', onMessage)

  const unsub = mcp.subscribe((notification) => {
    win.postMessage(
      {
        channel,
        direction: 'notification',
        payload: notification,
      } satisfies BridgeEnvelope,
      expectedOrigin,
    )
  })

  return () => {
    unsub()
    win.removeEventListener('message', onMessage)
    if (definedOnWindow) {
      try {
        Reflect.deleteProperty(win as unknown as object, '__webmcp')
      } catch {
        // ignore
      }
    }
  }
}
