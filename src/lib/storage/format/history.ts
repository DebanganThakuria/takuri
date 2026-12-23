// A codex entry's `history` in front matter. Chapters, places and holders are written by title or name when
// that says which one is meant, and by id otherwise; what names nothing is kept exactly as it is.

import type { Chapter, Entity, HistoryRecord, Project } from '../../types'
import { uid } from '../../util'
import { objects, restOf } from './common'

/** The front matter keys of a record that hold text. */
const TEXT_KEYS = ['chapter', 'place', 'holder', 'note'] as const

/** The value written for a record named `name`: the name when it is its alone, else the id. */
function reference<T extends { id: string }>(items: readonly T[], id: string | undefined, namesOf: (x: T) => string[]) {
  const name = items.find((x) => x.id === id)
  if (!name) return id
  const [own] = namesOf(name)
  const answering = items.filter((x) => namesOf(x).some((n) => n.toLowerCase() === own.toLowerCase()))
  return answering.length === 1 && !items.some((x) => x.id === own) ? own : id
}

/** The id a written value stands for: itself, else the record of that name, else the value kept as it is. */
function resolve<T extends { id: string }>(
  items: readonly T[],
  value: string | undefined,
  namesOf: (x: T) => string[],
) {
  if (value === undefined || items.some((x) => x.id === value)) return value
  const wanted = value.toLowerCase()
  return items.find((x) => namesOf(x).some((n) => n.toLowerCase() === wanted))?.id ?? value
}

const titleOf = (c: Chapter) => [c.title]
const namesOf = (e: Entity) => [e.name, ...e.aliases]

/** An entry's history as front matter. */
export function historyToFront(p: Project, e: Entity) {
  return e.history.map((r) => {
    const known = {
      id: r.id,
      chapter: reference(p.chapters, r.chapterId, titleOf),
      place: reference(p.entities, r.placeId, namesOf),
      holder: reference(p.entities, r.holderId, namesOf),
      lost: r.lost || undefined,
      date: r.date,
      note: r.note,
    }
    const given = Object.fromEntries(Object.entries(known).filter(([, v]) => v !== undefined && v !== ''))
    return { ...r.extra, ...given }
  })
}

/**
 * Reads an entry's `history`, which may have been edited by hand. Values of the wrong type are kept with the
 * keys Takuri does not understand; an item that is not a record is dropped with a warning.
 */
export function historyFromFront(value: unknown, p: Project, what: string, warnings: string[]): HistoryRecord[] {
  if (value !== undefined && value !== null && !Array.isArray(value))
    warnings.push(`${what} is not a list and was ignored`)
  const seen = new Set<string>()
  return objects(value, what, warnings).map((item) => {
    const rest = restOf(item, ['id', 'lost', 'date', ...TEXT_KEYS]) ?? {}
    const text: Partial<Record<(typeof TEXT_KEYS)[number], string>> = {}
    for (const key of TEXT_KEYS) {
      const v = item[key]
      if (typeof v === 'string' || typeof v === 'number') text[key] = String(v) || undefined
      else if (v !== undefined && v !== null) rest[key] = v
    }
    if (item.date !== undefined && !Number.isFinite(item.date)) rest.date = item.date
    if (item.lost !== undefined && typeof item.lost !== 'boolean') rest.lost = item.lost
    const id = typeof item.id === 'string' && item.id && !seen.has(item.id) ? item.id : uid('hs')
    seen.add(id)
    const record: HistoryRecord = {
      id,
      chapterId: resolve(p.chapters, text.chapter, titleOf),
      placeId: resolve(p.entities, text.place, namesOf),
      holderId: resolve(p.entities, text.holder, namesOf),
      lost: item.lost === true || undefined,
      date: Number.isFinite(item.date) ? (item.date as number) : undefined,
      note: text.note,
      extra: Object.keys(rest).length ? rest : undefined,
    }
    return Object.fromEntries(Object.entries(record).filter(([, v]) => v !== undefined)) as unknown as HistoryRecord
  })
}
