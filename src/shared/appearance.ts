import type { CustomAppearance, SavedCustomTheme, ThemeMode } from './types'

export const ACCENT_PRESETS = [
  { name: '广晟中国红', color: '#e60012' },
  { name: '广晟国际绿', color: '#00a651' },
  { name: '大圣金', color: '#f5b82e' },
  { name: '暖橙活力', color: '#f2792a' },
  { name: '商务蓝', color: '#2563eb' },
  { name: '极光紫', color: '#7c3aed' },
  { name: '草莓粉', color: '#ec4899' },
  { name: '石墨灰', color: '#334155' }
] as const

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`
}

export const BUILTIN_WALLPAPERS = [
  {
    id: 'guangsheng-faith',
    name: '广晟风华',
    preview: 'linear-gradient(135deg, #fff5f5 0%, #ffffff 48%, #ecfdf5 100%)',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fff6f6"/>
            <stop offset="50%" stop-color="#ffffff"/>
            <stop offset="100%" stop-color="#f0fdf4"/>
          </linearGradient>
          <radialGradient id="gs1" cx="16%" cy="18%" r="48%">
            <stop offset="0%" stop-color="#e60012" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#e60012" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="gs2" cx="86%" cy="22%" r="46%">
            <stop offset="0%" stop-color="#00a651" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#00a651" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="gs3" cx="72%" cy="82%" r="44%">
            <stop offset="0%" stop-color="#f5b82e" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#f5b82e" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#g)"/>
        <rect width="1200" height="800" fill="url(#gs1)"/>
        <rect width="1200" height="800" fill="url(#gs2)"/>
        <rect width="1200" height="800" fill="url(#gs3)"/>
        <g stroke="#e60012" stroke-opacity="0.10" stroke-width="1.2" fill="none">
          <path d="M90 120 L280 70 L420 210 L210 290 Z"/>
          <path d="M280 70 L210 290"/>
          <path d="M920 560 L1110 470 L1050 710 Z"/>
        </g>
        <g stroke="#00a651" stroke-opacity="0.12" stroke-width="1.4" fill="none">
          <path d="M780 90 C880 120 960 190 1120 110"/>
          <path d="M810 130 C910 160 990 230 1150 150"/>
          <path d="M840 170 C940 200 1020 270 1180 190"/>
        </g>
      </svg>
    `)
  },
  {
    id: 'aurora-mist',
    name: '晨雾微光',
    preview: 'linear-gradient(135deg, #dbeafe 0%, #ede9fe 52%, #fce7f3 100%)',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#dbeafe"/>
            <stop offset="50%" stop-color="#ede9fe"/>
            <stop offset="100%" stop-color="#fce7f3"/>
          </linearGradient>
          <radialGradient id="b1" cx="20%" cy="22%" r="48%">
            <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="b2" cx="82%" cy="76%" r="52%">
            <stop offset="0%" stop-color="#f472b6" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="#f472b6" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#g)"/>
        <rect width="1200" height="800" fill="url(#b1)"/>
        <rect width="1200" height="800" fill="url(#b2)"/>
      </svg>
    `)
  },
  {
    id: 'sakura-cloud',
    name: '樱落云霞',
    preview: 'linear-gradient(135deg, #ffe4f1 0%, #fff1f5 50%, #ffedd5 100%)',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ffd6e8"/>
            <stop offset="52%" stop-color="#fff0f6"/>
            <stop offset="100%" stop-color="#ffedd5"/>
          </linearGradient>
          <radialGradient id="c1" cx="76%" cy="24%" r="45%">
            <stop offset="0%" stop-color="#fb7185" stop-opacity="0.36"/>
            <stop offset="100%" stop-color="#fb7185" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="c2" cx="22%" cy="82%" r="50%">
            <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#fbbf24" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#g)"/>
        <rect width="1200" height="800" fill="url(#c1)"/>
        <rect width="1200" height="800" fill="url(#c2)"/>
      </svg>
    `)
  },
  {
    id: 'bamboo-breeze',
    name: '青竹漫雾',
    preview: 'linear-gradient(135deg, #dcfce7 0%, #e0f2fe 55%, #ecfdf5 100%)',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#dcfce7"/>
            <stop offset="55%" stop-color="#e0f2fe"/>
            <stop offset="100%" stop-color="#ecfdf5"/>
          </linearGradient>
          <radialGradient id="m1" cx="25%" cy="28%" r="46%">
            <stop offset="0%" stop-color="#34d399" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#34d399" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="m2" cx="80%" cy="72%" r="48%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#g)"/>
        <rect width="1200" height="800" fill="url(#m1)"/>
        <rect width="1200" height="800" fill="url(#m2)"/>
      </svg>
    `)
  },
  {
    id: 'deep-starlight',
    name: '深海星夜',
    preview: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #0c4a6e 100%)',
    url: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0f172a"/>
            <stop offset="55%" stop-color="#1e1b4b"/>
            <stop offset="100%" stop-color="#0c4a6e"/>
          </linearGradient>
          <radialGradient id="s1" cx="72%" cy="26%" r="42%">
            <stop offset="0%" stop-color="#6366f1" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#6366f1" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="s2" cx="24%" cy="76%" r="46%">
            <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#g)"/>
        <rect width="1200" height="800" fill="url(#s1)"/>
        <rect width="1200" height="800" fill="url(#s2)"/>
        <g fill="#e0f2fe" opacity="0.55">
          <circle cx="180" cy="140" r="2.2"/><circle cx="340" cy="90" r="1.5"/>
          <circle cx="520" cy="180" r="2"/><circle cx="760" cy="120" r="2.4"/>
          <circle cx="960" cy="210" r="1.8"/><circle cx="1060" cy="95" r="2.2"/>
          <circle cx="260" cy="390" r="1.6"/><circle cx="880" cy="460" r="2"/>
          <circle cx="640" cy="620" r="1.8"/><circle cx="1020" cy="640" r="2.1"/>
        </g>
      </svg>
    `)
  }
] as const

export interface AppearanceCombo {
  id: string
  name: string
  theme?: ThemeMode
  preview: string
  accentColor: string
  appearance: Partial<CustomAppearance>
}

export const APPEARANCE_COMBOS: AppearanceCombo[] = [
  {
    id: 'guangsheng-red-green',
    name: '广晟红绿',
    theme: 'guangsheng',
    preview: 'linear-gradient(135deg, #e60012 0%, #f5b82e 52%, #00a651 100%)',
    accentColor: '#e60012',
    appearance: {
      accentColor: '#e60012',
      bgColor: undefined,
      sidebarColor: undefined,
      bgImage: BUILTIN_WALLPAPERS[0].url,
      bgOverlay: 0.45,
      bgBlur: 0,
      cardOpacity: 0.94
    }
  },
  {
    id: 'aurora-glass',
    name: '极光玻璃',
    theme: 'slate',
    preview: 'linear-gradient(135deg, #c4b5fd 0%, #93c5fd 55%, #f9a8d4 100%)',
    accentColor: '#7c3aed',
    appearance: {
      accentColor: '#7c3aed',
      bgColor: undefined,
      sidebarColor: undefined,
      bgImage: BUILTIN_WALLPAPERS[1].url,
      bgOverlay: 0.58,
      bgBlur: 2,
      cardOpacity: 0.9
    }
  },
  {
    id: 'sakura-glow',
    name: '樱落粉霞',
    theme: 'cute',
    preview: 'linear-gradient(135deg, #fbcfe8 0%, #fda4af 55%, #fed7aa 100%)',
    accentColor: '#ec4899',
    appearance: {
      accentColor: '#ec4899',
      bgColor: undefined,
      sidebarColor: undefined,
      bgImage: BUILTIN_WALLPAPERS[2].url,
      bgOverlay: 0.54,
      bgBlur: 0,
      cardOpacity: 0.92
    }
  },
  {
    id: 'bamboo-zen',
    name: '青竹森系',
    theme: 'eyecare',
    preview: 'linear-gradient(135deg, #86efac 0%, #6ee7b7 55%, #7dd3fc 100%)',
    accentColor: '#059669',
    appearance: {
      accentColor: '#059669',
      bgColor: undefined,
      sidebarColor: undefined,
      bgImage: BUILTIN_WALLPAPERS[3].url,
      bgOverlay: 0.6,
      bgBlur: 0,
      cardOpacity: 0.92
    }
  },
  {
    id: 'starlight-neon',
    name: '深海星夜',
    preview: 'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #0284c7 100%)',
    accentColor: '#38bdf8',
    appearance: {
      accentColor: '#38bdf8',
      bgColor: '#0b1120',
      sidebarColor: '#0f1729',
      bgImage: BUILTIN_WALLPAPERS[4].url,
      bgOverlay: 0.48,
      bgBlur: 0,
      cardOpacity: 0.88
    }
  }
]

export function normalizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const s = raw.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(s)) return s
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`
  }
  return undefined
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const norm = normalizeHexColor(hex)
  if (!norm) return null
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16)
  }
}

export function darkenHex(hex: string, ratio = 0.16): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  const f = 1 - ratio
  const r = clamp(rgb.r * f)
  const g = clamp(rgb.g * f)
  const b = clamp(rgb.b * f)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

export function isDarkHex(hex?: string): boolean {
  const rgb = hex ? hexToRgb(hex) : null
  if (!rgb) return false
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
  return luminance < 0.45
}

export function rgbaFromHex(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return `rgba(37, 99, 235, ${alpha})`
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`
}

export function isSafeImageSrc(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  const s = raw.trim()
  if (!s || s.length > 2_000_000) return false
  return s.startsWith('data:image/') || s.startsWith('https://') || s.startsWith('http://')
}

function clampNum(raw: unknown, min: number, max: number): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
  return Math.max(min, Math.min(max, raw))
}

export function sanitizeCustomAppearance(raw: unknown): CustomAppearance | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const src = raw as Record<string, unknown>
  const out: CustomAppearance = {}

  const accentColor = normalizeHexColor(src.accentColor)
  if (accentColor) out.accentColor = accentColor

  const bgColor = normalizeHexColor(src.bgColor)
  if (bgColor) out.bgColor = bgColor

  const sidebarColor = normalizeHexColor(src.sidebarColor)
  if (sidebarColor) out.sidebarColor = sidebarColor

  if (isSafeImageSrc(src.bgImage)) out.bgImage = src.bgImage.trim()
  const bgOverlay = clampNum(src.bgOverlay, 0, 0.95)
  if (bgOverlay !== undefined) out.bgOverlay = Math.round(bgOverlay * 100) / 100

  const bgBlur = clampNum(src.bgBlur, 0, 20)
  if (bgBlur !== undefined) out.bgBlur = Math.round(bgBlur)

  const cardOpacity = clampNum(src.cardOpacity, 0.65, 1)
  if (cardOpacity !== undefined) out.cardOpacity = Math.round(cardOpacity * 100) / 100

  if (isSafeImageSrc(src.logoImage)) out.logoImage = src.logoImage.trim()

  if (typeof src.brandName === 'string' && src.brandName.trim()) {
    out.brandName = src.brandName.trim().slice(0, 24)
  }
  if (typeof src.brandSubtitle === 'string' && src.brandSubtitle.trim()) {
    out.brandSubtitle = src.brandSubtitle.trim().slice(0, 36)
  }

  return Object.keys(out).length > 0 ? out : undefined
}

export function hasCustomAppearance(custom?: CustomAppearance): boolean {
  if (!custom) return false
  return Boolean(
    custom.accentColor ||
      custom.bgColor ||
      custom.sidebarColor ||
      custom.bgImage ||
      custom.logoImage ||
      custom.brandName ||
      custom.brandSubtitle
  )
}

export function sanitizeSavedCustomThemes(raw: unknown): SavedCustomTheme[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: SavedCustomTheme[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const src = item as Record<string, unknown>
    const id = typeof src.id === 'string' && src.id.trim() ? src.id.trim().slice(0, 40) : ''
    const name = typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 24) : ''
    if (!id || !name || seen.has(id)) continue
    const appearance = sanitizeCustomAppearance(src.appearance)
    if (!appearance) continue
    seen.add(id)
    out.push({
      id,
      name,
      appearance,
      createdAt:
        typeof src.createdAt === 'string' && src.createdAt.trim()
          ? src.createdAt.trim()
          : new Date().toISOString()
    })
    if (out.length >= 24) break
  }
  return out
}

export const CUSTOM_APPEARANCE_CSS_KEYS = [
  '--primary',
  '--primary-deep',
  '--primary-soft',
  '--terra',
  '--terra-deep',
  '--terra-soft',
  '--btn-shadow',
  '--bg',
  '--sidebar-bg',
  '--card',
  '--card-subtle',
  '--card-hover',
  '--ink',
  '--ink-soft',
  '--ink-faint',
  '--line',
  '--line-strong',
  '--input-bg',
  '--report-bg',
  '--custom-bg-scrim',
  '--custom-bg-blur'
] as const

export function buildAppearanceCssVars(
  custom: CustomAppearance | undefined,
  theme: ThemeMode
): Record<string, string> {
  const vars: Record<string, string> = {}
  if (!custom) return vars
  const bg = normalizeHexColor(custom.bgColor)
  const isDark = bg ? isDarkHex(bg) : theme === 'dark'

  const accent = normalizeHexColor(custom.accentColor)
  if (accent) {
    const deep = darkenHex(accent, 0.16)
    const soft = rgbaFromHex(accent, isDark ? 0.2 : 0.12)
    vars['--primary'] = accent
    vars['--primary-deep'] = deep
    vars['--primary-soft'] = soft
    vars['--terra'] = accent
    vars['--terra-deep'] = deep
    vars['--terra-soft'] = soft
    vars['--btn-shadow'] = `0 2px 8px ${rgbaFromHex(accent, 0.26)}`
  }

  if (bg) {
    vars['--bg'] = bg
    if (isDark) {
      vars['--card'] = '#131c2e'
      vars['--card-subtle'] = '#182338'
      vars['--card-hover'] = '#1c2840'
      vars['--ink'] = '#e2e8f0'
      vars['--ink-soft'] = '#94a3b8'
      vars['--ink-faint'] = '#64748b'
      vars['--line'] = 'rgba(148, 163, 184, 0.16)'
      vars['--line-strong'] = 'rgba(148, 163, 184, 0.28)'
      vars['--input-bg'] = '#0f172a'
      vars['--report-bg'] = '#0f172a'
    }
  }

  const sidebar = normalizeHexColor(custom.sidebarColor)
  if (sidebar) {
    vars['--sidebar-bg'] = `linear-gradient(180deg, ${sidebar} 0%, ${darkenHex(sidebar, 0.05)} 100%)`
  } else if (bg && isDark) {
    vars['--sidebar-bg'] = 'linear-gradient(180deg, #0f1729 0%, #0b1120 100%)'
  }

  if (custom.bgImage && isSafeImageSrc(custom.bgImage)) {
    const overlay = custom.bgOverlay ?? (isDark ? 0.56 : 0.42)
    const blur = custom.bgBlur ?? 0
    const cardOp = custom.cardOpacity ?? 0.88
    const scrimBase = bg ?? (isDark ? '#0b1120' : '#ffffff')
    vars['--custom-bg-scrim'] = rgbaFromHex(scrimBase, overlay)
    vars['--custom-bg-blur'] = `${blur}px`

    const cardBase = isDark ? '#131c2e' : theme === 'eyecare' ? '#f2f7f1' : '#ffffff'
    const subtleBase = isDark ? '#182338' : theme === 'eyecare' ? '#e9f1ea' : '#f8fafc'
    vars['--card'] = rgbaFromHex(cardBase, cardOp)
    vars['--card-subtle'] = rgbaFromHex(subtleBase, Math.max(0.55, cardOp - 0.08))
    if (!sidebar) {
      const sbBase = isDark ? '#0f1729' : '#f4f6f9'
      vars['--sidebar-bg'] = rgbaFromHex(sbBase, Math.min(0.94, cardOp + 0.02))
    }
  }

  return vars
}
