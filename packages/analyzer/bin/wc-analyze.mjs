#!/usr/bin/env node
// `wc-analyze` 的**稳定 bin 入口**：真正的实现是构建产物 `dist/index.js`（顶层 `await main()`）。
//
// 为什么需要这一层壳（踩过的坑）：
//   pnpm 在**安装时**如果 bin 的目标文件不存在，就**不会创建** node_modules/.bin 链接，
//   只打一条 WARN（`Failed to create bin ... ENOENT`）。
//   而 `dist/` 是被 gitignore 的构建产物 → 全新 clone 上先 `pnpm install` 再构建，
//   `.bin/wc-analyze` 永远不会出现 → `pnpm analyze` 报 `wc-analyze: not found`（CI 就这么挂的）。
//   让 bin 指向这个**始终存在**的文件，链接就能正常建出来；dist 未构建时给出可操作的提示。
//
// 实测：pnpm 11.5.1 复现与验证见本仓库提交记录（先 install 后 build 的时序问题）。
try {
  await import('../dist/index.js')
} catch (error) {
  console.error('[wc-analyze] 找不到构建产物 dist/index.js —— 请先构建 @webassistant/analyzer：')
  console.error('  pnpm --filter @webassistant/analyzer build')
  console.error(`  ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
