// Pure helpers over the data model: new records and reading order. No store
// access, so the file format and storage code can use them too.

import { produce } from 'immer'
import type {
  Board,
  BoardCard,
  Chapter,
  ChapterStatus,
  Entity,
  EntityKind,
  Lane,
  Project,
  TimelineEvent,
  Volume,
} from './types'
import { now, pickColor, uid } from './util'

/** Label and colour for each chapter status, in workflow order. */
export const STATUS_META: Record<ChapterStatus, { label: string; color: string }> = {
  idea: { label: 'Idea', color: '#9AA0A8' },
  outline: { label: 'Outline', color: '#8D7BE0' },
  draft: { label: 'Draft', color: '#E3B04B' },
  revised: { label: 'Revised', color: '#E8875B' },
  final: { label: 'Final', color: '#4DB3A0' },
}

/** Labels and blurbs for each kind of codex entry. */
export const KIND_META: Record<EntityKind, { label: string; plural: string; blurb: string }> = {
  character: { label: 'Character', plural: 'Characters', blurb: 'People, monsters, gods and everyone in between.' },
  location: { label: 'Location', plural: 'Locations', blurb: 'Realms, cities, ruins, the tavern on the corner.' },
  item: { label: 'Item', plural: 'Items', blurb: 'Artifacts, weapons, heirlooms, cursed rings.' },
  faction: { label: 'Faction', plural: 'Factions', blurb: 'Sects, guilds, houses, empires and cabals.' },
  lore: { label: 'Lore', plural: 'Lore', blurb: 'Magic rules, history, religions, prophecies.' },
}

/** A new codex entry of `kind`, with sensible defaults. */
export function newEntity(
  kind: EntityKind,
  name = `New ${KIND_META[kind].label.toLowerCase()}`,
  extra: Partial<Entity> = {},
): Entity {
  const t = now()
  return {
    id: uid(kind.slice(0, 3)),
    kind,
    name,
    aliases: [],
    summary: '',
    body: '',
    color: pickColor(name + t),
    tags: [],
    fields: [],
    progression: [],
    history: [],
    status: kind === 'character' ? 'alive' : undefined,
    createdAt: t,
    updatedAt: t,
    ...extra,
  }
}

/** A new volume at position `order`. */
export function newVolume(title: string, order: number): Volume {
  return { id: uid('vol'), title, order }
}

/** A new timeline lane. */
export function newLane(name: string, color: string): Lane {
  return { id: uid('lane'), name, color }
}

/** A new, empty chapter in a volume. */
export function newChapter(volumeId: string, order: number, title = 'Untitled chapter'): Chapter {
  const t = now()
  return {
    id: uid('ch'),
    volumeId,
    title,
    order,
    status: 'idea',
    synopsis: '',
    body: '',
    snapshots: [],
    suggestions: [],
    createdAt: t,
    updatedAt: t,
  }
}

/** Chapters in reading order: by volume, then position. */
export function orderedChapters(p: Project): Chapter[] {
  const vOrder = new Map(p.volumes.map((v) => [v.id, v.order]))
  return p.chapters.toSorted(
    (a, b) => (vOrder.get(a.volumeId) ?? 0) - (vOrder.get(b.volumeId) ?? 0) || a.order - b.order,
  )
}

/** The threads of a board that still have both their cards. */
function tiedThreads(b: Board) {
  const cards = new Set(b.cards.map((c) => c.id))
  return b.threads.filter((t) => cards.has(t.from) && cards.has(t.to))
}

/**
 * `p` with every chapter in a volume and every timeline event on a lane that exist, so that none is left
 * invisible: strays move to the last volume or the first lane, made if there is none. A thread missing one of
 * its cards is dropped. `p` itself when all are at home.
 */
export function adoptStrays(p: Project): Project {
  const volumes = new Set(p.volumes.map((v) => v.id))
  const lanes = new Set(p.lanes.map((l) => l.id))
  const isStrayChapter = (c: Chapter) => !volumes.has(c.volumeId)
  const isStrayEvent = (e: TimelineEvent) => !lanes.has(e.laneId)
  const loose = p.boards.some((b) => tiedThreads(b).length < b.threads.length)
  if (!loose && !p.chapters.some(isStrayChapter) && !p.events.some(isStrayEvent)) return p
  return produce(p, (d) => {
    for (const b of d.boards) b.threads = tiedThreads(b)
    const strays = d.chapters.filter(isStrayChapter)
    if (strays.length) {
      if (!d.volumes.length) d.volumes.push(newVolume('Volume One', 0))
      const volumeId = d.volumes.at(-1)!.id
      let order = Math.max(-1, ...d.chapters.filter((c) => c.volumeId === volumeId).map((c) => c.order))
      for (const c of strays) Object.assign(c, { volumeId, order: ++order })
    }
    const events = d.events.filter(isStrayEvent)
    if (!events.length) return
    if (!d.lanes.length) d.lanes.push(newLane('Main plot', '#E8875B'))
    for (const e of events) e.laneId = d.lanes[0].id
  })
}

/** A chapter's number in reading order, from 1. */
export function chapterNumber(p: Project, id: string) {
  return orderedChapters(p).findIndex((c) => c.id === id) + 1
}

/** The text a card shows as its title: the note, or the name of what it pins. */
export function cardTitle(p: Project, c: BoardCard) {
  if (c.ref.type === 'note') return c.text ?? ''
  if (c.ref.type === 'entity') return p.entities.find((e) => e.id === c.ref.id)?.name
  if (c.ref.type === 'chapter') return p.chapters.find((e) => e.id === c.ref.id)?.title
  return p.events.find((e) => e.id === c.ref.id)?.title
}
