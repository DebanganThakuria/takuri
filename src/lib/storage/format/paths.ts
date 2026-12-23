// Where each record of a story lives inside its folder. File names are for
// humans; the id in front matter is what ties a file to its record.

import type { Chapter, Entity, EntityKind, Project, Snapshot } from '../../types'
import { orderedChapters } from '../../model'
import { slugify } from '../../util'

/** The codex folder for each kind of entry. */
export const KIND_DIR: Record<EntityKind, string> = {
  character: 'characters',
  location: 'locations',
  item: 'items',
  faction: 'factions',
  lore: 'lore',
}
/** The kind of entry kept in each codex folder. */
export const DIR_KIND: Record<string, EntityKind> = Object.fromEntries(
  Object.entries(KIND_DIR).map(([k, v]) => [v, k as EntityKind]),
)

/** Files with one fixed path in every story. */
export const STORY_FILE = 'story.md'
export const LOG_FILE = 'writing-log.md'
export const TIMELINE_FILE = 'timeline.md'
export const PLANTS_FILE = 'plot/plants.md'
export const AGENTS_FILE = 'AGENTS.md'
export const BIBLE_FILE = 'STORY-BIBLE.md'
/** Files Takuri writes from the rest of the story; they are never read back. */
export const GENERATED_FILES = new Set([AGENTS_FILE, BIBLE_FILE])

const pad = (n: number) => String(n).padStart(2, '0')

/** `chapters/VV-CC-slug.md`: volume and chapter numbers, then the title. */
export function chapterPath(p: Project, c: Chapter) {
  const v = p.volumes.find((x) => x.id === c.volumeId)
  return `chapters/${pad((v?.order ?? 0) + 1)}-${pad(c.order + 1)}-${slugify(c.title)}.md`
}

/** `codex/<kind>/slug.md`. */
function entityPath(e: Entity) {
  return `codex/${KIND_DIR[e.kind]}/${slugify(e.name)}.md`
}

/** A snapshot's time as a file name: `2026-12-13T10-42-07` (UTC). */
const snapshotStamp = (at: number) => new Date(at).toISOString().slice(0, 19).replace(/:/g, '-')

/** `snapshots/<chapter-id>/<time>.md`. */
function snapshotPath(chapterId: string, s: Snapshot) {
  return `snapshots/${chapterId}/${snapshotStamp(s.at)}.md`
}

/** The kind of record a path holds, judged by folder alone. */
type RecordKind = 'chapter' | 'entity' | 'board' | 'arc' | 'map' | 'world' | 'snapshot' | 'suggestions'

/** Which kind of record file `path` is, or null for single files, assets and anything else. */
export function recordKind(path: string): RecordKind | null {
  if (!path.endsWith('.md')) return null
  const parts = path.split('/')
  if (parts[0] === 'chapters' && parts.length === 2) return 'chapter'
  if (parts[0] === 'codex' && parts.length === 3 && DIR_KIND[parts[1]]) return 'entity'
  if (parts[0] === 'boards' && parts.length === 2) return 'board'
  if (parts[0] === 'plot' && parts[1] === 'arcs' && parts.length === 3) return 'arc'
  if (parts[0] === 'maps' && parts.length === 2) return 'map'
  if (parts[0] === 'world' && parts.length === 2) return 'world'
  if (parts[0] === 'snapshots' && parts.length === 3) return 'snapshot'
  if (parts[0] === 'suggestions' && parts.length === 2) return 'suggestions'
  return null
}

/** The key of a chapter's suggestions file among the record paths, apart from the chapter's own. */
export const suggestionsKey = (chapterId: string) => `suggestions:${chapterId}`

/** The path of every record file (by record id), with name collisions resolved. Paths in `reserved` are never given out. */
export function recordPaths(p: Project, reserved: ReadonlySet<string> = new Set()): Map<string, string> {
  const out = new Map<string, string>()
  const used = new Set(reserved)
  const put = (id: string, path: string) => {
    let final = path
    for (let n = 2; used.has(final); n++)
      final = path.replace(/\.md$/, `-${n === 2 ? id.slice(-4) : `${id.slice(-4)}-${n}`}.md`)
    used.add(final)
    out.set(id, final)
  }
  for (const c of orderedChapters(p)) put(c.id, chapterPath(p, c))
  for (const e of p.entities) put(e.id, entityPath(e))
  for (const b of p.boards) put(b.id, `boards/${slugify(b.name)}.md`)
  for (const a of p.arcs) put(a.id, `plot/arcs/${slugify(a.name)}.md`)
  for (const m of p.maps) put(m.id, `maps/${slugify(m.name)}.md`)
  for (const s of p.powerSystems) put(s.id, `world/${slugify(s.name)}.md`)
  for (const c of p.chapters) for (const s of c.snapshots ?? []) put(s.id, snapshotPath(c.id, s))
  for (const c of p.chapters) if (c.suggestions.length) put(suggestionsKey(c.id), `suggestions/${c.id}.md`)
  return out
}
