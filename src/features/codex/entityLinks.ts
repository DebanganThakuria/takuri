import { orderedChapters } from '../../lib/actions'
import { mentionsOf } from '../../lib/cache'
import type { Entity, Project } from '../../lib/types'

/** A board thread that touches the entry, described from its side. */
interface ThreadLink {
  board: string
  boardId: string
  other: string
  otherColor: string
  label: string
  out: boolean
  color: string
}

/** Everywhere an entry shows up: chapters, board threads, events, maps, factions and places inside it. */
export function linksOf(p: Project, e: Entity) {
  const chapters = orderedChapters(p)
  const appearances = chapters
    .map((c, i) => ({ c, i, linked: mentionsOf(p, c).some((x) => x.id === e.id) }))
    .filter((x) => x.linked)
    .map((x) => ({ ...x, n: countMentions(x.c.body, [e.name, ...e.aliases]) }))
  const threads: ThreadLink[] = []
  for (const b of p.boards) {
    const mine = new Set(b.cards.filter((c) => c.ref.type === 'entity' && c.ref.id === e.id).map((c) => c.id))
    for (const t of b.threads) {
      const out = mine.has(t.from)
      if (!out && !mine.has(t.to)) continue
      const otherCard = b.cards.find((c) => c.id === (out ? t.to : t.from))
      let other = '?'
      let otherColor = 'var(--text-3)'
      if (otherCard?.ref.type === 'entity') {
        const x = p.entities.find((y) => y.id === otherCard.ref.id)
        other = x?.name ?? '?'
        otherColor = x?.color ?? otherColor
      } else if (otherCard?.ref.type === 'note') other = `Note: ${(otherCard.text ?? '').slice(0, 40)}`
      else if (otherCard?.ref.type === 'chapter')
        other = p.chapters.find((y) => y.id === otherCard.ref.id)?.title ?? '?'
      else if (otherCard?.ref.type === 'event') other = p.events.find((y) => y.id === otherCard.ref.id)?.title ?? '?'
      threads.push({ board: b.name, boardId: b.id, other, otherColor, label: t.label, out, color: t.color })
    }
  }
  const events = p.events.filter((ev) => ev.entityIds.includes(e.id)).toSorted((a, b) => a.start - b.start)
  const pins = p.maps
    .filter((m) => m.kind === 'image')
    .flatMap((m) => m.pins.filter((pin) => pin.locationId === e.id).map((pin) => ({ m, pin })))
  const journeys = p.maps
    .filter((m) => m.kind === 'image')
    .flatMap((m) => m.journeys.filter((j) => j.entityId === e.id).map((j) => ({ m, j })))
  const placed = p.maps.flatMap((m) =>
    m.kind === 'tiles' ? m.places.filter((x) => x.locationId === e.id).map(() => ({ m })) : [],
  )
  const tileJourneys = p.maps.flatMap((m) =>
    m.kind === 'tiles' ? m.journeys.filter((j) => j.entityId === e.id).map((j) => ({ m, j })) : [],
  )
  const pov = chapters.filter((c) => c.povId === e.id)
  const factions = p.entities.filter((x) => x.kind === 'faction' && x.memberIds?.includes(e.id))
  const inside = p.entities.filter((x) => x.parentId === e.id)
  return {
    appearances,
    threads,
    events,
    pins,
    journeys,
    placed,
    tileJourneys,
    pov,
    factions,
    inside,
    total: chapters.length,
  }
}

/** Whole-word, case-insensitive mentions of any of the names longer than two letters. */
function countMentions(text: string, names: string[]) {
  const lower = text.toLowerCase()
  let n = 0
  for (const name of names.filter((x) => x.length > 2)) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
      'gu',
    )
    n += (lower.match(re) ?? []).length
  }
  return n
}
