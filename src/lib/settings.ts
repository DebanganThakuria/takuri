// Preferences, kept per browser in localStorage (they are not part of a story).

import type { Settings } from './types'
import { readLocalJson } from './localJson'

const SETTINGS_KEY = 'takuri:settings'

/** The editor text sizes in pixels the writer can pick, in Settings and from the editor toolbar. */
export const EDITOR_SIZE = { min: 14, max: 26 } as const

/** The settings a new browser starts with. */
export const DEFAULT_SETTINGS: Settings = {
  theme: 'sepia',
  followSystem: false,
  uiFont: 'figtree',
  uiScale: 1,
  editorFont: 'literata',
  editorSize: 19,
  editorLineHeight: 1.75,
  editorWidth: 720,
  editorMode: 'write',
  typewriter: false,
  spellcheck: true,
  showWordCount: true,
  smartQuotes: true,
  reduceMotion: false,
  boardSnap: false,
  boardMinimap: true,
  threadStyle: 'silk',
  autosaveSeconds: 1,
  snapshotOnLeave: false,
}

/**
 * Saved settings over the defaults. Keys this version no longer has, and values
 * of the wrong type, are dropped, so old or hand-edited settings cannot leak in.
 */
export function loadSettings(): Settings {
  const saved = (readLocalJson(SETTINGS_KEY) ?? {}) as Record<string, unknown>
  const known = Object.entries(DEFAULT_SETTINGS).filter(([key, fallback]) => typeof saved[key] === typeof fallback)
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(known.map(([key]) => [key, saved[key]])) }
}

/** Saves settings for the next visit. */
export function storeSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}
