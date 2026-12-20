// Core data model for a Takuri project. Everything a story needs lives in one
// Project object so it can be saved, exported and synced as plain files.
// The map types live in mapTypes.ts and are re-exported from here.

import type { WorldMap } from './mapTypes'

export type * from './mapTypes'

export type EntityKind = 'character' | 'location' | 'item' | 'faction' | 'lore'

export const ENTITY_KINDS: EntityKind[] = ['character', 'location', 'item', 'faction', 'lore']

export interface ProgressEntry {
  id: string
  chapterId?: string
  /** Label shown on the chart, e.g. "After the trial". Falls back to chapter title. */
  label?: string
  /** Index into the character's power system tiers. */
  tier?: number
  stats: Record<string, number>
  note?: string
}

export interface Entity {
  id: string
  kind: EntityKind
  name: string
  aliases: string[]
  /** One-line hook shown on cards. */
  summary: string
  /** Free-form markdown notes. */
  body: string
  color: string
  tags: string[]
  image?: string
  /** Custom key/value facts: age, eye colour, population... */
  fields: { key: string; value: string }[]
  /** Location hierarchy, or a character's home. */
  parentId?: string
  // Character-only
  role?: string
  status?: 'alive' | 'dead' | 'missing' | 'unknown'
  powerSystemId?: string
  progression: ProgressEntry[]
  // Faction / relations
  memberIds?: string[]
  createdAt: number
  updatedAt: number
}

export type ChapterStatus = 'idea' | 'outline' | 'draft' | 'revised' | 'final'

export interface Snapshot {
  id: string
  at: number
  label: string
  body: string
}

export interface Chapter {
  id: string
  volumeId: string
  title: string
  order: number
  status: ChapterStatus
  synopsis: string
  body: string
  povId?: string
  wordGoal?: number
  /** Webnovel release date (ISO yyyy-mm-dd). */
  releaseDate?: string
  snapshots: Snapshot[]
  createdAt: number
  updatedAt: number
}

export interface Volume {
  id: string
  title: string
  order: number
  collapsed?: boolean
}

export interface Lane {
  id: string
  name: string
  color: string
}

export interface TimelineEvent {
  id: string
  title: string
  summary: string
  /** In-world time, in calendar units (e.g. years). Decimals allowed. */
  start: number
  end?: number
  laneId: string
  color?: string
  entityIds: string[]
  chapterId?: string
}

export interface BoardCard {
  id: string
  /** What the card shows. 'note' cards hold their own text. */
  ref: { type: 'entity' | 'chapter' | 'event' | 'note'; id?: string }
  x: number
  y: number
  text?: string
  color?: string
  w?: number
}

export interface Thread {
  id: string
  from: string // card id
  to: string // card id
  label: string
  color: string
  style: 'solid' | 'dashed' | 'dotted'
}

export interface Board {
  id: string
  name: string
  cards: BoardCard[]
  threads: Thread[]
  viewport?: { x: number; y: number; zoom: number }
}

export interface Arc {
  id: string
  name: string
  color: string
  summary: string
  beats: Beat[]
}

export interface Beat {
  id: string
  title: string
  note: string
  chapterId?: string
  done: boolean
}

/** Foreshadowing: something planted early that must pay off later. */
export interface Plant {
  id: string
  title: string
  note: string
  plantedIn?: string // chapter id
  paidIn?: string // chapter id
  importance: 'minor' | 'major' | 'critical'
}

export interface PowerTier {
  id: string
  name: string
  color: string
  description: string
}

export interface PowerSystem {
  id: string
  name: string
  tiers: PowerTier[]
  stats: string[]
}

export interface Era {
  id: string
  name: string
  start: number
  color: string
}

export interface Calendar {
  unit: string // "Year", "Cycle"
  eras: Era[]
}

export interface Project {
  id: string
  title: string
  subtitle: string
  author: string
  genre: string
  synopsis: string
  cover?: string
  /** Generated cover palette, see BookCover. */
  coverTheme?: string
  createdAt: number
  updatedAt: number
  dailyGoal: number
  /** yyyy-mm-dd → words written that day */
  writingLog: Record<string, number>
  volumes: Volume[]
  chapters: Chapter[]
  entities: Entity[]
  boards: Board[]
  lanes: Lane[]
  events: TimelineEvent[]
  maps: WorldMap[]
  arcs: Arc[]
  plants: Plant[]
  powerSystems: PowerSystem[]
  calendar: Calendar
}

export type ThemeId = 'sepia' | 'sepia-night' | 'salt' | 'wine' | 'rosewater' | 'hearth' | 'dusk' | 'meadow'

export interface Settings {
  theme: ThemeId
  followSystem: boolean
  uiFont: 'figtree' | 'atkinson' | 'literata'
  uiScale: number
  editorFont: 'literata' | 'newsreader' | 'fraunces' | 'figtree' | 'atkinson' | 'jetbrains'
  editorSize: number
  editorLineHeight: number
  editorWidth: number
  editorMode: 'write' | 'split' | 'preview'
  typewriter: boolean
  spellcheck: boolean
  showWordCount: boolean
  smartQuotes: boolean
  reduceMotion: boolean
  boardSnap: boolean
  boardMinimap: boolean
  threadStyle: 'silk' | 'straight' | 'step'
  autosaveSeconds: number
  snapshotOnLeave: boolean
}
