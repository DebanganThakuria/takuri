// Tracking: recording where characters are and who holds items, and answering for a chapter. An entry's own
// history is read with get_entry.

import { chapterNumber } from '../../model'
import { everyoneAt, historyInOrder, isTracked, type State } from '../../tracking'
import type { Entity, HistoryRecord, Project } from '../../types'
import { now, plural, uid } from '../../util'
import { page } from '../page'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'

const ROWS_PER_PAGE = 100

interface RecordInput {
  entryId: string
  recordId?: string
  chapterId?: string
  placeId?: string
  holderId?: string
  lost?: boolean
  date?: number | null
  note?: string
}

const nameOf = (p: Project, id: string | undefined) => p.entities.find((e) => e.id === id)?.name

/** An entry's history in reading order, with names beside ids. */
export function historyRows(p: Project, e: Entity) {
  return historyInOrder(p, e).map(({ record, position }) => ({
    recordId: record.id,
    chapterId: record.chapterId,
    chapter: position === undefined ? '(deleted chapter)' : p.chapters.find((c) => c.id === record.chapterId)!.title,
    number: position === undefined ? undefined : position + 1,
    placeId: record.placeId,
    place: nameOf(p, record.placeId),
    holderId: record.holderId,
    holder: nameOf(p, record.holderId),
    lost: record.lost,
    date: record.date,
    note: record.note,
  }))
}

/** Refuses a place or holder that does not suit the entry. */
function checkTarget(p: Project, entry: Entity, { placeId, holderId, lost }: RecordInput) {
  if (entry.kind === 'character') {
    if (holderId !== undefined || lost !== undefined)
      throw new ToolError(`${entry.name} is a character: give placeId, not holderId or lost.`)
    const place = placeId ? find(p.entities, placeId, 'codex entry', 'list_entries') : undefined
    if (place && place.kind !== 'location')
      throw new ToolError(`${place.name} is a ${place.kind}; a character is placed in a location.`)
    return
  }
  if (placeId !== undefined)
    throw new ToolError(`${entry.name} is an item: give holderId (a location if it lies there) or lost, not placeId.`)
  if (lost && holderId) throw new ToolError('A lost item has no holder: give holderId or lost, not both.')
  const holder = holderId ? find(p.entities, holderId, 'codex entry', 'list_entries') : undefined
  if (holder && (holder.kind === 'item' || holder.kind === 'lore'))
    throw new ToolError(`${holder.name} is ${holder.kind}; a holder is a character, a faction or a location.`)
}

/** Checks one record of a call and returns the entry it is for. */
function checkRecord(p: Project, input: RecordInput) {
  const entry = find(p.entities, input.entryId, 'codex entry', 'list_entries')
  if (!isTracked(entry)) throw new ToolError(`${entry.name} is a ${entry.kind}; only characters and items are tracked.`)
  checkTarget(p, entry, input)
  if (input.chapterId) find(p.chapters, input.chapterId, 'chapter', 'list_chapters')
  if (input.recordId) find(entry.history, input.recordId, 'history record', 'get_entry')
  else {
    if (!input.chapterId) throw new ToolError('A new record needs the chapterId it holds from.')
    const says = entry.kind === 'character' ? input.placeId !== undefined : input.holderId !== undefined || !!input.lost
    if (!says)
      throw new ToolError(
        entry.kind === 'character'
          ? 'A new record of a character needs placeId (an empty string if nobody knows where they are).'
          : 'A new record of an item needs holderId (an empty string if nobody knows) or lost.',
      )
  }
  return entry
}

/** Sets what the call gives; an empty string or null clears it. */
function writeRecord(record: HistoryRecord, { chapterId, placeId, holderId, lost, date, note }: RecordInput) {
  assignGiven<HistoryRecord>(record, { chapterId: chapterId || undefined, note })
  if (placeId !== undefined) record.placeId = placeId || undefined
  if (holderId !== undefined) {
    record.holderId = holderId || undefined
    record.lost = undefined
  }
  if (lost !== undefined) record.lost = lost || undefined
  if (lost) record.holderId = undefined
  if (date !== undefined) record.date = date ?? undefined
}

function recordHistory({ records }: { records: RecordInput[] }, p: Project) {
  const names = new Set(records.map((input) => checkRecord(p, input).name))
  const ids = records.map((input) => input.recordId ?? uid('hs'))
  const about = names.size === 1 ? [...names][0] : plural(names.size, 'entry', 'entries')
  const changed = applyChange(`Recorded ${plural(records.length, 'move')} of ${about}`, (d) => {
    for (const [i, input] of records.entries()) {
      const e = d.entities.find((x) => x.id === input.entryId)!
      if (!input.recordId) e.history.push({ id: ids[i] })
      writeRecord(
        e.history.find((r) => r.id === ids[i])!,
        input,
      )
      e.updatedAt = now()
    }
  })
  return { recordIds: ids, changed }
}

/** The names a state points at. */
function described(p: Project, state: State) {
  const placeId = 'placeId' in state ? state.placeId : undefined
  const holderId = state.at === 'holder' ? state.holderId : undefined
  const from = state.record?.chapterId
  return {
    at: state.at,
    placeId,
    place: nameOf(p, placeId),
    holderId,
    holder: nameOf(p, holderId),
    since: from === undefined ? undefined : { chapterId: from, number: chapterNumber(p, from) },
    date: state.record?.date,
    note: state.record?.note,
  }
}

function whereIsEveryone({ chapterId, cursor }: { chapterId: string; cursor?: string }, p: Project) {
  find(p.chapters, chapterId, 'chapter', 'list_chapters')
  const rows = everyoneAt(p, chapterId).map(({ entity, state }) => ({
    entryId: entity.id,
    name: entity.name,
    kind: entity.kind,
    ...described(p, state),
  }))
  const { items, ...rest } = page(rows, cursor, ROWS_PER_PAGE)
  return { entries: items, ...rest }
}

/** The handlers of the tracking tools. */
export const trackingTools = {
  record_history: recordHistory,
  where_is_everyone: whereIsEveryone,
} satisfies Record<string, Handler>
