import { useEffect } from 'react'
import { useStore } from '../lib/store'

/** CSS font stacks for each interface font setting. */
const FONT_UI: Record<string, string> = {
  figtree: "'Figtree Variable', system-ui, sans-serif",
  atkinson: "'Atkinson Hyperlegible Next Variable', system-ui, sans-serif",
  literata: "'Literata Variable', Georgia, serif",
}

const DARK_THEMES = ['sepia-night', 'salt', 'wine', 'hearth', 'dusk']

/** Applies theme, motion, interface font and scale to the document, following the system theme if asked. */
export function useAppearance() {
  const { theme, followSystem, reduceMotion, uiFont, uiScale } = useStore((s) => s.settings)
  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      let shown = theme
      if (followSystem) {
        const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
        const isDark = DARK_THEMES.includes(theme)
        if (dark !== isDark) shown = dark ? 'sepia-night' : 'sepia'
      }
      root.dataset.theme = shown
      root.dataset.reduceMotion = String(reduceMotion)
      root.style.setProperty('--font-ui', FONT_UI[uiFont])
      root.style.setProperty('--ui-scale', String(uiScale))
      const meta = document.querySelector('meta[name="theme-color"]')
      meta?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim())
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme, followSystem, reduceMotion, uiFont, uiScale])
}
