// @webassistant/mcp-browser
// 浏览器内标准 MCP 能力层（mcp ability）：框架无关，直接运行在用户真实 Tab 的 runtime 之上。
export {
  createBrowserMcp,
  type BrowserMcpAbility,
  type BrowserMcpOptions,
} from './browserMcp.js'
export {
  compactSignature,
  createManifestStore,
  type ManifestStore,
  type ManifestStoreOptions,
  type PageSearchHit,
} from './manifestStore.js'
export {
  createObservationBuffer,
  matchesObservation,
  type ObservationBuffer,
  type ObservationBufferOptions,
  type ObservationWaitResult,
} from './observationBuffer.js'
export {
  createToolExecutor,
  type RawToolResult,
  type ToolExecutor,
  type ToolExecutorOptions,
  type ToolProjection,
} from './toolExecutor.js'
export {
  attachWebMcpAdapter,
  type ModelContextLike,
  type WebMcpAdapterOptions,
  type WebMcpAdapterState,
  type WebMcpSource,
} from './webMcpAdapter.js'
export {
  WINDOW_BRIDGE_CHANNEL,
  attachWindowBridge,
  type WindowBridgeActivity,
  type WindowBridgeHandle,
  type WindowBridgeOptions,
  type WindowBridgeTarget,
} from './windowBridge.js'
export {
  DEFAULT_LOCAL_MCP_WS_URL,
  WS_BRIDGE_SESSION_STORAGE_KEY,
  createWsBridge,
  type BrowserToServerWsFrame,
  type ServerToBrowserWsFrame,
  type WebSocketConstructorLike,
  type WebSocketLike,
  type WsBridgeConnectOverride,
  type WsBridgeController,
  type WsBridgeOptions,
  type WsBridgeState,
  type WsBridgeStatus,
} from './wsBridge.js'
