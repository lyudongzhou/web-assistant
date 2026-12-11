// 浮层子 MCP 渲染器注册表（插件化扩展点）：
// 宿主业务方无需修改 OverlayHost.vue，只需调用 registerOverlayRenderer(kind, Component)
// 即可接入任意自定义 UI 库（Element Plus / Ant Design / Tailwind / 原生 HTML）编写的浮层内容组件。
import { markRaw, reactive, type Component } from 'vue'

const registry = reactive<Record<string, Component>>({})

/** 注册或覆写指定 kind 的子 MCP 浮层渲染组件 */
export function registerOverlayRenderer(kind: string, component: Component): void {
  registry[kind] = markRaw(component)
}

/** 按 kind 查询已注册的自定义渲染组件（未注册时返回 undefined，回退内置视图） */
export function getOverlayRenderer(kind: string): Component | undefined {
  return registry[kind]
}

/** 列出所有已动态注册的自定义浮层类型 */
export function listRegisteredOverlayKinds(): string[] {
  return Object.keys(registry)
}
