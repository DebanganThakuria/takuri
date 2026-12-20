// Pure helpers over the data model: new records and reading order. No store
// access, so the file format and storage code can use them too.

import type { Chapter, ChapterStatus, Entity, EntityKind, Project, Volume } from './types'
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

/** A chapter's number in reading order, from 1. */
export function chapterNumber(p: Project, id: string) {
  return orderedChapters(p).findIndex((c) => c.id === id) + 1
}
