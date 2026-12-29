// @webassistant/mcp-server
// 收敛版标准 MCP Server：仅通过本地反向 WebSocket 独占控制单个浏览器页面，绝不暴露底层 DOM 点击权限。
export {
  DEFAULT_WS_HOST,
  DEFAULT_WS_PORT,
  createBrowserSessionHub,
  type BrowserSessionHub,
  type BrowserSessionHubOptions,
  type ConnectedBrowserSession,
  type HeartbeatSnapshot,
} from './sessionHub.js'
export {
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  createMcpStdioServer,
  type McpStdioServer,
  type McpStdioServerOptions,
} from './mcpStdioServer.js'
export {
  getDaemonStateDir,
  getDaemonStatePath,
  readDaemonState,
  removeDaemonState,
  startWaDaemon,
  type DaemonStateFile,
  type WaDaemonHandle,
  type WaDaemonOptions,
} from './daemon.js'
