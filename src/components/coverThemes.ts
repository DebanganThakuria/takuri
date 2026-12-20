/** Cover palettes: deep, warm, bookshop colours. [from, to, ink accent] */
export const COVER_THEMES: Record<string, { name: string; from: string; to: string; accent: string }> = {
  ember: { name: 'Ember', from: '#6e2618', to: '#c45a30', accent: '#f6c27a' },
  saffron: { name: 'Saffron', from: '#7a4b0e', to: '#d39a2e', accent: '#fff0c8' },
  plum: { name: 'Plum', from: '#341a33', to: '#86406c', accent: '#f4b9c9' },
  salt: { name: 'Salt', from: '#0b1b45', to: '#2b4fa0', accent: '#f3bccc' },
  moss: { name: 'Moss', from: '#1f3326', to: '#5d7c45', accent: '#e7d69a' },
  rose: { name: 'Rose', from: '#5e2131', to: '#c56a7a', accent: '#ffe1dc' },
  ink: { name: 'Ink', from: '#1c1714', to: '#4a3a30', accent: '#e8b86b' },
  lagoon: { name: 'Lagoon', from: '#103535', to: '#2c7c75', accent: '#f1d8a6' },
}

/** A stable 32-bit FNV-1a hash of a string, used to vary covers by story. */
export function seedHash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0
  return h
}

/** The named cover theme, or one picked from the seed when none is set. */
export function coverThemeFor(seed: string, theme?: string) {
  const keys = Object.keys(COVER_THEMES)
  return COVER_THEMES[theme && COVER_THEMES[theme] ? theme : keys[seedHash(seed) % keys.length]]
}
