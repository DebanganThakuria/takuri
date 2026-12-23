// The timeline: lanes and events.

import { newEvent } from '../../actions'
import type { Project, TimelineEvent } from '../../types'
import { SWATCHES, uid } from '../../util'
import { page } from '../page'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'

const EVENTS_PER_PAGE = 100

const findLane = (p: Project, id: string) => find(p.lanes, id, 'timeline lane', 'get_timeline')

function getTimeline(
  { laneId, entryId, chapterId, cursor }: { laneId?: string; entryId?: string; chapterId?: string; cursor?: string },
  p: Project,
) {
  if (laneId) findLane(p, laneId)
  if (entryId) find(p.entities, entryId, 'codex entry', 'list_entries')
  if (chapterId) find(p.chapters, chapterId, 'chapter', 'list_chapters')
  const events = p.events
    .filter(
      (e) =>
        (!laneId || e.laneId === laneId) &&
        (!entryId || e.entityIds.includes(entryId)) &&
        (!chapterId || e.chapterId === chapterId),
    )
    .toSorted((a, b) => a.start - b.start)
    .map((e) => ({
      eventId: e.id,
      title: e.title,
      summary: e.summary,
      start: e.start,
      end: e.end,
      laneId: e.laneId,
      chapterId: e.chapterId,
      entries: e.entityIds.map((id) => ({ entryId: id, name: p.entities.find((x) => x.id === id)?.name })),
    }))
  const { items, ...rest } = page(events, cursor, EVENTS_PER_PAGE)
  return {
    unit: p.calendar.unit,
    eras: p.calendar.eras.map(({ name, start }) => ({ name, start })),
    lanes: p.lanes.map((l) => ({ laneId: l.id, name: l.name, color: l.color })),
    events: items,
    ...rest,
  }
}

function saveLane({ laneId, name, color }: { laneId?: string; name?: string; color?: string }, p: Project) {
  const old = laneId ? findLane(p, laneId) : undefined
  if (!old && !name) throw new ToolError('A new lane needs a name.')
  const id = old?.id ?? uid('lane')
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the timeline lane ${name ?? old!.name}`, (d) => {
    if (!old) d.lanes.push({ id, name: name!, color: color ?? SWATCHES[d.lanes.length % SWATCHES.length] })
    else
      assignGiven(
        d.lanes.find((l) => l.id === id)!,
        { name, color },
      )
  })
  return { laneId: id, changed }
}

interface EventInput {
  eventId?: string
  title?: string
  summary?: string
  start?: number
  end?: number | null
  laneId?: string
  chapterId?: string
  entryIds?: string[]
}

function checkEvent(p: Project, input: EventInput, old?: TimelineEvent) {
  if (input.laneId) findLane(p, input.laneId)
  if (input.chapterId) find(p.chapters, input.chapterId, 'chapter', 'list_chapters')
  for (const id of input.entryIds ?? []) find(p.entities, id, 'codex entry', 'list_entries')
  const start = input.start ?? old?.start
  const end = input.end === undefined ? old?.end : input.end
  if (start !== undefined && end !== undefined && end !== null && end < start)
    throw new ToolError(`An event cannot end (${end}) before it starts (${start}).`)
}

function writeEvent(e: TimelineEvent, { title, summary, start, end, laneId, chapterId, entryIds }: EventInput) {
  assignGiven(e, { title, summary, start, laneId, entityIds: entryIds && [...new Set(entryIds)] })
  if (end !== undefined) e.end = end ?? undefined
  if (chapterId !== undefined) e.chapterId = chapterId || undefined
}

function saveEvent(input: EventInput, p: Project) {
  const old = input.eventId ? find(p.events, input.eventId, 'timeline event', 'get_timeline') : undefined
  const { title, start, laneId } = input
  if (!old && (!title || start === undefined || !laneId))
    throw new ToolError(
      'A new event needs a title, a start and a laneId (from get_timeline, or make one with save_lane).',
    )
  checkEvent(p, input, old)
  const fresh = old ? undefined : newEvent(laneId!, start!, title)
  const eventId = old?.id ?? fresh!.id
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the event ${title ?? old!.title}`, (d) => {
    if (fresh) d.events.push(fresh)
    writeEvent(
      d.events.find((e) => e.id === eventId)!,
      input,
    )
  })
  return { eventId, changed }
}

/** The handlers of the timeline tools. */
export const timelineTools = {
  get_timeline: getTimeline,
  save_lane: saveLane,
  save_event: saveEvent,
} satisfies Record<string, Handler>
