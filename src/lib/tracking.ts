// Who is where and who holds what, chapter by chapter. A record holds from its chapter until the next one in
// reading order; before the first record nothing is known, and nothing is guessed. An item held by a
// character is wherever that character is: that is worked out here and never stored.

import type { Entity, HistoryRecord, Project } from './types'
import { orderedChapters } from './model'

/** Whether entries of this kind are tracked: characters by place, items by holder. */
export const isTracked = (e: Entity) => e.kind === 'character' || e.kind === 'item'

/**
 * What is true of a tracked entry at a chapter. `unknown`: nothing says. `gone`: the record names a place or
 * holder that no longer exists. `record` is the history record that says so, absent before the first one.
 */
export type State =
  | { at: 'unknown'; record?: HistoryRecord }
  | { at: 'gone' | 'lost'; record: HistoryRecord }
  | { at: 'place'; placeId: string; record: HistoryRecord }
  | { at: 'holder'; holderId: string; placeId?: string; record: HistoryRecord }

/** The reading position of every chapter, from 0. */
function positions(p: Project) {
  return new Map(orderedChapters(p).map((c, i) => [c.id, i]))
}

/**
 * An entry's records in reading order, each with its chapter's position. Records of a chapter that no longer
 * exists come last, without one: they are kept and shown, but say nothing about any chapter.
 */
export function historyInOrder(p: Project, e: Entity): { record: HistoryRecord; position?: number }[] {
  const at = positions(p)
  return e.history
    .map((record) => ({ record, position: record.chapterId === undefined ? undefined : at.get(record.chapterId) }))
    .toSorted((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity))
}

/** A function giving the state of any tracked entry at one chapter. */
function stateReader(p: Project, chapterId: string): (e: Entity) => State {
  const at = positions(p)
  const now = at.get(chapterId) ?? -1
  const byId = new Map(p.entities.map((e) => [e.id, e]))

  /** The record in force: the latest in reading order, and of one chapter's records the last noted. */
  const recordOf = (e: Entity) => {
    let found: HistoryRecord | undefined
    let best = -1
    for (const record of e.history) {
      const position = at.get(record.chapterId ?? '')
      if (position !== undefined && position <= now && position >= best) [found, best] = [record, position]
    }
    return found
  }

  const stateOf = (e: Entity): State => {
    const record = recordOf(e)
    if (!record) return { at: 'unknown' }
    if (e.kind === 'item' && record.lost) return { at: 'lost', record }
    const id = e.kind === 'item' ? record.holderId : record.placeId
    if (!id) return { at: 'unknown', record }
    const target = byId.get(id)
    if (!target) return { at: 'gone', record }
    if (target.kind === 'location') return { at: 'place', placeId: id, record }
    if (e.kind !== 'item') return { at: 'unknown', record }
    const holder = target.kind === 'character' ? stateOf(target) : undefined
    return { at: 'holder', holderId: id, placeId: holder?.at === 'place' ? holder.placeId : undefined, record }
  }
  return stateOf
}

/** Where a character is, or who holds an item, at a chapter. */
export function stateAt(p: Project, e: Entity, chapterId: string): State {
  return stateReader(p, chapterId)(e)
}

/** Every character and item with its state at a chapter, by name. */
export function everyoneAt(p: Project, chapterId: string): { entity: Entity; state: State }[] {
  const stateOf = stateReader(p, chapterId)
  return p.entities
    .filter(isTracked)
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((entity) => ({ entity, state: stateOf(entity) }))
}

/** An entry's latest record in reading order, or undefined when none holds from any chapter. */
export function latestRecord(p: Project, e: Entity): HistoryRecord | undefined {
  return historyInOrder(p, e).findLast((x) => x.position !== undefined)?.record
}

/** A state in a few words ("In Emberfall", "Held by Sefa"), or undefined when nothing is known. */
export function describeState(p: Project, e: Entity, state: State): string | undefined {
  const nameOf = (id: string) => p.entities.find((x) => x.id === id)!.name
  const item = e.kind === 'item'
  switch (state.at) {
    case 'unknown':
      return undefined
    case 'lost':
      return 'Lost'
    case 'gone':
      return item ? 'Held by someone no longer in the codex' : 'In a place no longer in the codex'
    case 'place':
      return `${item ? 'Lies in' : 'In'} ${nameOf(state.placeId)}`
    case 'holder':
      return `Held by ${nameOf(state.holderId)}`
  }
}
