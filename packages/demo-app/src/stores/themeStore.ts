// 外观与主题实验室状态：实时驱动 Dock（--wa-*）与浮层（--ov-*）的 CSS Design Tokens，
// 直观展示「零侵入改肤色 / 改材质 / 改尺寸」的 L1 级扩展能力，并支持导出可直接复制的 CSS 代码。
import { computed, reactive, ref, watch } from 'vue'
import { reportData } from '../utils/httpClient'

export type ThemePresetId = 'spatial' | 'midnight' | 'emerald' | 'amber'
export type RadiusScale = 'rounded' | 'standard' | 'sharp'
export type DockWidthScale = 'compact' | 'standard' | 'wide'
export type OverlaySkinId = 'follow' | 'glass' | 'dark' | 'wireframe'

export interface ThemePresetMeta {
  id: ThemePresetId
  label: string
  desc: string
  swatch: string
  accent: string
  isDark: boolean
  wa: Record<string, string>
  ov: Record<string, string>
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'spatial',
    label: '空间瓷白',
    desc: '通透磨砂白 + 钴蓝点缀（默认）',
    swatch: '#f8fafc',
    accent: '#2563eb',
    isDark: false,
    wa: {
      '--wa-primary': '#2563eb',
      '--wa-panel-bg': 'rgba(255, 255, 255, 0.94)',
      '--wa-head-bg': 'rgba(248, 250, 252, 0.78)',
      '--wa-surface': 'rgba(255, 255, 255, 0.88)',
      '--wa-input-bar-bg': 'rgba(255, 255, 255, 0.72)',
      '--wa-input-bg': '#ffffff',
      '--wa-assistant-bubble-bg': '#f1f5f9',
      '--wa-trace-bg': '#f8fafc',
      '--wa-text': '#0f172a',
      '--wa-text-strong': '#0f172a',
      '--wa-text-secondary': '#475569',
      '--wa-text-muted': '#64748b',
      '--wa-border': 'rgba(15, 23, 42, 0.09)',
      '--wa-border-strong': 'rgba(15, 23, 42, 0.16)',
      '--wa-border-light': 'rgba(15, 23, 42, 0.06)',
      '--wa-toggle-bg': 'rgba(15, 23, 42, 0.9)',
      '--wa-toggle-text': '#f8fafc',
    },
    ov: {
      '--ov-bg': 'rgba(255, 255, 255, 0.95)',
      '--ov-head-bg': 'rgba(248, 250, 252, 0.88)',
      '--ov-foot-bg': 'rgba(248, 250, 252, 0.72)',
      '--ov-text': '#0f172a',
      '--ov-text-secondary': '#475569',
      '--ov-border': 'rgba(15, 23, 42, 0.1)',
      '--ov-focus-border': '#2563eb',
      '--ov-shadow': '0 22px 52px -18px rgba(15, 23, 42, 0.22), 0 4px 14px -4px rgba(15, 23, 42, 0.08)',
    },
  },
  {
    id: 'midnight',
    label: '暗夜极客',
    desc: '深曜石暗色面板 + 电光青蓝',
    swatch: '#0f172a',
    accent: '#38bdf8',
    isDark: true,
    wa: {
      '--wa-primary': '#38bdf8',
      '--wa-primary-contrast': '#082f49',
      '--wa-panel-bg': 'rgba(15, 23, 42, 0.94)',
      '--wa-head-bg': 'rgba(30, 41, 59, 0.85)',
      '--wa-surface': 'rgba(30, 41, 59, 0.76)',
      '--wa-input-bar-bg': 'rgba(15, 23, 42, 0.88)',
      '--wa-input-bg': '#1e293b',
      '--wa-assistant-bubble-bg': '#1e293b',
      '--wa-trace-bg': '#0f172a',
      '--wa-text': '#f1f5f9',
      '--wa-text-strong': '#ffffff',
      '--wa-text-secondary': '#cbd5e1',
      '--wa-text-muted': '#94a3b8',
      '--wa-border': 'rgba(148, 163, 184, 0.18)',
      '--wa-border-strong': 'rgba(148, 163, 184, 0.28)',
      '--wa-border-light': 'rgba(148, 163, 184, 0.12)',
      '--wa-toggle-bg': 'linear-gradient(135deg, #0f172a, #0284c7)',
      '--wa-toggle-text': '#f8fafc',
    },
    ov: {
      '--ov-bg': 'rgba(15, 23, 42, 0.94)',
      '--ov-head-bg': 'rgba(30, 41, 59, 0.92)',
      '--ov-foot-bg': 'rgba(15, 23, 42, 0.86)',
      '--ov-text': '#f8fafc',
      '--ov-text-secondary': '#94a3b8',
      '--ov-border': 'rgba(148, 163, 184, 0.2)',
      '--ov-focus-border': '#38bdf8',
      '--ov-shadow': '0 26px 64px -16px rgba(2, 6, 23, 0.65), 0 0 0 1px rgba(56, 189, 248, 0.18)',
    },
  },
  {
    id: 'emerald',
    label: '翡翠线性',
    desc: '清新薄荷质感 + 翠绿高亮',
    swatch: '#ecfdf5',
    accent: '#059669',
    isDark: false,
    wa: {
      '--wa-primary': '#059669',
      '--wa-panel-bg': 'rgba(255, 255, 255, 0.95)',
      '--wa-head-bg': 'rgba(236, 253, 245, 0.86)',
      '--wa-surface': 'rgba(240, 253, 250, 0.9)',
      '--wa-input-bar-bg': 'rgba(240, 253, 250, 0.72)',
      '--wa-input-bg': '#ffffff',
      '--wa-assistant-bubble-bg': '#ecfdf5',
      '--wa-trace-bg': '#f0fdf4',
      '--wa-text': '#064e3b',
      '--wa-text-strong': '#022c22',
      '--wa-text-secondary': '#047857',
      '--wa-text-muted': '#64748b',
      '--wa-border': 'rgba(5, 150, 105, 0.16)',
      '--wa-border-strong': 'rgba(5, 150, 105, 0.28)',
      '--wa-border-light': 'rgba(5, 150, 105, 0.1)',
      '--wa-toggle-bg': '#065f46',
      '--wa-toggle-text': '#ecfdf5',
    },
    ov: {
      '--ov-bg': 'rgba(255, 255, 255, 0.96)',
      '--ov-head-bg': 'rgba(236, 253, 245, 0.9)',
      '--ov-foot-bg': 'rgba(240, 253, 250, 0.8)',
      '--ov-text': '#022c22',
      '--ov-text-secondary': '#047857',
      '--ov-border': 'rgba(5, 150, 105, 0.18)',
      '--ov-focus-border': '#059669',
      '--ov-shadow': '0 22px 48px -18px rgba(5, 150, 105, 0.22)',
    },
  },
  {
    id: 'amber',
    label: '暖金商务',
    desc: '象牙暖调 + 琥珀金品牌色',
    swatch: '#fffbeb',
    accent: '#d97706',
    isDark: false,
    wa: {
      '--wa-primary': '#d97706',
      '--wa-panel-bg': 'rgba(255, 253, 248, 0.96)',
      '--wa-head-bg': 'rgba(255, 247, 237, 0.9)',
      '--wa-surface': 'rgba(255, 251, 235, 0.9)',
      '--wa-input-bar-bg': 'rgba(255, 251, 235, 0.76)',
      '--wa-input-bg': '#ffffff',
      '--wa-assistant-bubble-bg': '#fef3c7',
      '--wa-trace-bg': '#fffbeb',
      '--wa-text': '#451a03',
      '--wa-text-strong': '#290f02',
      '--wa-text-secondary': '#78350f',
      '--wa-text-muted': '#92400e',
      '--wa-border': 'rgba(217, 119, 6, 0.18)',
      '--wa-border-strong': 'rgba(217, 119, 6, 0.3)',
      '--wa-border-light': 'rgba(217, 119, 6, 0.1)',
      '--wa-toggle-bg': '#78350f',
      '--wa-toggle-text': '#fffbeb',
    },
    ov: {
      '--ov-bg': 'rgba(255, 253, 248, 0.96)',
      '--ov-head-bg': 'rgba(255, 247, 237, 0.92)',
      '--ov-foot-bg': 'rgba(255, 251, 235, 0.82)',
      '--ov-text': '#290f02',
      '--ov-text-secondary': '#78350f',
      '--ov-border': 'rgba(217, 119, 6, 0.2)',
      '--ov-focus-border': '#d97706',
      '--ov-shadow': '0 22px 48px -18px rgba(180, 83, 9, 0.22)',
    },
  },
]

const OVERLAY_SKIN_OVERRIDES: Record<Exclude<OverlaySkinId, 'follow'>, Record<string, string>> = {
  glass: {
    '--ov-bg': 'rgba(255, 255, 255, 0.84)',
    '--ov-head-bg': 'rgba(255, 255, 255, 0.62)',
    '--ov-foot-bg': 'rgba(248, 250, 252, 0.58)',
    '--ov-text': '#0f172a',
    '--ov-text-secondary': '#475569',
    '--ov-border': 'rgba(255, 255, 255, 0.72)',
    '--ov-focus-border': '#2563eb',
    '--ov-shadow': '0 24px 60px -16px rgba(37, 99, 235, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
  },
  dark: {
    '--ov-bg': 'rgba(15, 23, 42, 0.95)',
    '--ov-head-bg': 'rgba(30, 41, 59, 0.94)',
    '--ov-foot-bg': 'rgba(15, 23, 42, 0.9)',
    '--ov-text': '#f8fafc',
    '--ov-text-secondary': '#94a3b8',
    '--ov-border': 'rgba(148, 163, 184, 0.22)',
    '--ov-focus-border': '#38bdf8',
    '--ov-shadow': '0 28px 64px -16px rgba(2, 6, 23, 0.72)',
  },
  wireframe: {
    '--ov-bg': '#ffffff',
    '--ov-head-bg': '#f8fafc',
    '--ov-foot-bg': '#ffffff',
    '--ov-text': '#0f172a',
    '--ov-text-secondary': '#334155',
    '--ov-border': '#0f172a',
    '--ov-focus-border': '#2563eb',
    '--ov-shadow': '6px 6px 0 rgba(15, 23, 42, 0.14)',
  },
}

const RADIUS_TOKENS: Record<RadiusScale, Record<string, string>> = {
  rounded: {
    '--wa-radius-lg': '22px',
    '--wa-radius': '16px',
    '--wa-radius-sm': '11px',
    '--ov-radius': '20px',
  },
  standard: {
    '--wa-radius-lg': '18px',
    '--wa-radius': '14px',
    '--wa-radius-sm': '9px',
    '--ov-radius': '16px',
  },
  sharp: {
    '--wa-radius-lg': '8px',
    '--wa-radius': '6px',
    '--wa-radius-sm': '5px',
    '--ov-radius': '8px',
  },
}

const WIDTH_TOKENS: Record<DockWidthScale, Record<string, string>> = {
  compact: { '--wa-dock-width': '376px', '--wa-sidebar-width': '360px' },
  standard: { '--wa-dock-width': '432px', '--wa-sidebar-width': '400px' },
  wide: { '--wa-dock-width': '500px', '--wa-sidebar-width': '460px' },
}

const STORAGE_KEY = 'wa_theme_customizer_v1'

export interface ThemeState {
  preset: ThemePresetId
  radius: RadiusScale
  dockWidth: DockWidthScale
  overlaySkin: OverlaySkinId
}

function loadInitial(): ThemeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThemeState>
      return {
        preset: parsed.preset && THEME_PRESETS.some((p) => p.id === parsed.preset) ? parsed.preset : 'spatial',
        radius: parsed.radius && parsed.radius in RADIUS_TOKENS ? parsed.radius : 'standard',
        dockWidth: parsed.dockWidth && parsed.dockWidth in WIDTH_TOKENS ? parsed.dockWidth : 'standard',
        overlaySkin: parsed.overlaySkin ?? 'follow',
      }
    }
  } catch {
    // ignore
  }
  return { preset: 'spatial', radius: 'standard', dockWidth: 'standard', overlaySkin: 'follow' }
}

export const themeState = reactive<ThemeState>(loadInitial())
export const themeCustomizerOpen = ref(false)

let themeOverlayOpener: ((open?: boolean) => void) | null = null

export function registerThemeOverlayOpener(fn: ((open?: boolean) => void) | null): void {
  themeOverlayOpener = fn
}

export function openThemeCustomizer(open = true): { open: boolean; theme: ThemeState } {
  themeCustomizerOpen.value = open
  themeOverlayOpener?.(open)
  return { open, theme: { ...themeState } }
}

export function resetThemeState(): ThemeState {
  themeState.preset = 'spatial'
  themeState.radius = 'standard'
  themeState.dockWidth = 'standard'
  themeState.overlaySkin = 'follow'
  reportData('active-theme', { ...themeState })
  return { ...themeState }
}

/** Shell Ambient MCP：供 AI 或宿主通过代码直接切换 Dock 与浮层主题、圆角与宽度 */
export function setTheme(patch: Partial<ThemeState> & { reset?: boolean } = {}): ThemeState {
  if (patch.reset) return resetThemeState()
  if (patch.preset && THEME_PRESETS.some((p) => p.id === patch.preset)) {
    themeState.preset = patch.preset
  }
  if (patch.radius && patch.radius in RADIUS_TOKENS) {
    themeState.radius = patch.radius
  }
  if (patch.dockWidth && patch.dockWidth in WIDTH_TOKENS) {
    themeState.dockWidth = patch.dockWidth
  }
  if (
    patch.overlaySkin &&
    (patch.overlaySkin === 'follow' || patch.overlaySkin in OVERLAY_SKIN_OVERRIDES)
  ) {
    themeState.overlaySkin = patch.overlaySkin
  }
  reportData('active-theme', { ...themeState })
  return { ...themeState }
}

export const activeThemeTokens = computed<Record<string, string>>(() => {
  const preset = THEME_PRESETS.find((p) => p.id === themeState.preset) ?? THEME_PRESETS[0]
  const ovTokens =
    themeState.overlaySkin === 'follow' ? preset.ov : OVERLAY_SKIN_OVERRIDES[themeState.overlaySkin]
  return {
    '--wa-primary-contrast': '#ffffff',
    ...preset.wa,
    ...ovTokens,
    ...RADIUS_TOKENS[themeState.radius],
    ...WIDTH_TOKENS[themeState.dockWidth],
  }
})

/** 生成可直接复制到宿主项目的 CSS Token 代码片段 */
export const generatedCssSnippet = computed(() => {
  const entries = Object.entries(activeThemeTokens.value)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')
  return `:root {\n${entries}\n}`
})

export const isOverlayDark = computed(() => {
  if (themeState.overlaySkin === 'dark') return true
  if (themeState.overlaySkin !== 'follow') return false
  const preset = THEME_PRESETS.find((p) => p.id === themeState.preset)
  return preset?.isDark ?? false
})

function applyTokensToRoot(tokens: Record<string, string>): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  for (const [k, v] of Object.entries(tokens)) {
    root.style.setProperty(k, v)
  }
}

watch(
  activeThemeTokens,
  (tokens) => {
    applyTokensToRoot(tokens)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(themeState))
    } catch {
      // ignore
    }
  },
  { immediate: true },
)
