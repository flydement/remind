import type { ThemeMode } from '@shared/types'
import logoSlate from './assets/logo-slate.svg'
import guangshengLogo from './assets/guangsheng-logo.png'
import logoEyecare from './assets/logo-eyecare.svg'
import logoMinimal from './assets/logo-minimal.svg'
import logoCute from './assets/logo-cute.svg'
import pinkCatAvatar from './assets/pink-cat-avatar.svg'
import logoCartoon from './assets/logo-cartoon.svg'
import logoPaper from './assets/logo-paper.svg'
import logoDark from './assets/logo-dark.svg'

export const THEME_LOGO: Record<ThemeMode, string> = {
  slate: logoSlate,
  guangsheng: guangshengLogo,
  eyecare: logoEyecare,
  minimal: logoMinimal,
  cute: logoCute,
  pinkcat: pinkCatAvatar,
  cartoon: logoCartoon,
  paper: logoPaper,
  dark: logoDark
}

export function getThemeLogo(theme: ThemeMode): string {
  return THEME_LOGO[theme] ?? logoSlate
}
