// Deleting: every deletion is confirmed by the writer in the app first.

import type { Draft } from 'immer'
import { removeBoardCards, removeChapter, removeEntity, removeLane } from '../../actions'
import { cardTitle } from '../../model'
import { useStore } from '../../store'
import type { Project, WorldMap } from '../../types'
import { plural } from '../../util'
import { askWriter } from '../confirm'
import type { DELETABLE } from '../schemas'
import { applyChange, find, SWITCHED, ToolError, type Handler } from '../tool'

type Kind = (typeof DELETABLE)[number]

/** One thing to delete: how to name it, what goes with it, and how to take it out. */
interface Deletion {
  what: string
  consequence?: string
  remove: (d: Draft<Project>) => void
}

/** The record with `id` among the lists inside other records, and the one holding it. */
function findWithin<O extends { id: string }, T extends { id: string }>(
  owners: readonly O[],
  itemsOf: (owner: O) => readonly T[],
  id: string,
  what: string,
  source: string,
) {
  const owner = owners.find((o) => itemsOf(o).some((x) => x.id === id))
  const item = find(owner ? itemsOf(owner) : [], id, what, source)
  return { owner: owner!, item }
}

/** Removes the record with `id` from a list. */
function drop<T extends { id: string }>(items: T[], id: string) {
  items.splice(
    items.findIndex((x) => x.id === id),
    1,
  )
}

/** A map's journeys, of either kind. */
const journeysOf = (m: WorldMap): readonly { id: string; entityId: string }[] => m.journeys

const DELETIONS: Record<Kind, (p: Project, id: string) => Deletion> = {
  entry(p, id) {
    const e = find(p.entities, id, 'codex entry', 'list_entries')
    return {
      what: e.name,
      consequence: 'It is removed from boards, maps and the timeline too. Chapters keep their text.',
      remove: (d) => removeEntity(d, id),
    }
  },
  history(p, id) {
    const { owner } = findWithin(p.entities, (e) => e.history, id, 'history record', 'get_entry')
    return {
      what: `a record of ${owner.name}’s ${owner.kind === 'item' ? 'holders' : 'whereabouts'}`,
      remove: (d) => drop(d.entities.find((e) => e.id === owner.id)!.history, id),
    }
  },
  progress(p, id) {
    const { owner } = findWithin(p.entities, (e) => e.progression, id, 'progression step', 'get_entry')
    return {
      what: `a progression step of ${owner.name}`,
      remove: (d) => drop(d.entities.find((e) => e.id === owner.id)!.progression, id),
    }
  },
  event(p, id) {
    const e = find(p.events, id, 'timeline event', 'get_timeline')
    return { what: `the event “${e.title}”`, remove: (d) => drop(d.events, id) }
  },
  lane(p, id) {
    const lane = find(p.lanes, id, 'timeline lane', 'get_timeline')
    const events = p.events.filter((e) => e.laneId === id).length
    return {
      what: `the timeline row “${lane.name}”`,
      consequence: events ? `Its ${plural(events, 'event')} go with it.` : undefined,
      remove: (d) => removeLane(d, id),
    }
  },
  arc(p, id) {
    const arc = find(p.arcs, id, 'story arc', 'get_plot')
    return {
      what: `the arc “${arc.name}”`,
      consequence: arc.beats.length ? `Its ${plural(arc.beats.length, 'beat')} go with it.` : undefined,
      remove: (d) => drop(d.arcs, id),
    }
  },
  beat(p, id) {
    const { owner, item } = findWithin(p.arcs, (a) => a.beats, id, 'beat', 'get_plot')
    return { what: `the beat “${item.title}”`, remove: (d) => drop(d.arcs.find((a) => a.id === owner.id)!.beats, id) }
  },
  plant(p, id) {
    const plant = find(p.plants, id, 'plant', 'get_plot')
    return { what: `the plant “${plant.title}”`, remove: (d) => drop(d.plants, id) }
  },
  board(p, id) {
    const board = find(p.boards, id, 'board', 'get_board')
    if (p.boards.length === 1) throw new ToolError('A story needs at least one board, so this one cannot go.')
    return {
      what: `the board “${board.name}”`,
      consequence: `Its ${plural(board.cards.length, 'card')} and ${plural(board.threads.length, 'thread')} are removed.`,
      remove: (d) => drop(d.boards, id),
    }
  },
  card(p, id) {
    const { owner, item } = findWithin(p.boards, (b) => b.cards, id, 'card', 'get_board')
    return {
      what: `the card “${cardTitle(p, item)?.slice(0, 60)}” from ${owner.name}`,
      consequence: 'Its threads are cut too.',
      remove: (d) =>
        removeBoardCards(
          d.boards.find((b) => b.id === owner.id)!,
          [id],
        ),
    }
  },
  thread(p, id) {
    const { owner } = findWithin(p.boards, (b) => b.threads, id, 'thread', 'get_board')
    return {
      what: `a thread on ${owner.name}`,
      remove: (d) => drop(d.boards.find((b) => b.id === owner.id)!.threads, id),
    }
  },
  map(p, id) {
    const map = find(p.maps, id, 'map', 'get_map')
    return {
      what: `the map “${map.name}”`,
      consequence: 'Everything painted and placed on it goes with it.',
      remove: (d) => drop(d.maps, id),
    }
  },
  journey(p, id) {
    const { owner, item } = findWithin(p.maps, journeysOf, id, 'journey', 'get_map')
    const who = p.entities.find((e) => e.id === item.entityId)?.name ?? 'someone'
    return {
      what: `the journey of ${who} on ${owner.name}`,
      consequence: 'The places stay on the map.',
      remove: (d) => drop<{ id: string }>(d.maps.find((m) => m.id === owner.id)!.journeys, id),
    }
  },
  chapter(p, id) {
    const c = find(p.chapters, id, 'chapter', 'list_chapters')
    if (c.body.trim() || c.synopsis.trim() || c.snapshots.some((s) => s.body.trim()))
      throw new ToolError(`${c.title} holds the writer’s words; only the writer deletes such a chapter.`)
    return { what: `the empty chapter “${c.title}”`, remove: (d) => removeChapter(d, id) }
  },
}

async function deleteItem({ type, id }: { type: Kind; id: string }, p: Project, signal?: AbortSignal) {
  const { what, consequence } = DELETIONS[type](p, id)
  const question = {
    title: `Delete ${what}?`,
    message: ['The assistant asks to delete this.', consequence, 'You can revert it afterwards.']
      .filter(Boolean)
      .join(' '),
    confirmLabel: 'Delete',
  }
  const answer = await askWriter(question, signal)
  if (answer === 'cancelled') throw new ToolError('The call was cancelled, so it was kept.')
  if (answer === 'no') throw new ToolError('The writer kept it. Do not ask again unless they tell you to.')
  if (answer === 'unanswered') throw new ToolError('The writer did not answer, so it was kept.')
  if (answer === 'unavailable') throw new ToolError('Takuri cannot ask the writer right now, so it was kept.')
  // The story may have changed, or been closed, while the question was open.
  const latest = useStore.getState().project
  if (latest?.id !== p.id) throw new ToolError(SWITCHED)
  const { remove } = DELETIONS[type](latest, id)
  applyChange(`Deleted ${what}`, remove)
  return { deleted: id }
}

/** The handler of the delete tool. */
export const deleteTools = { delete_item: deleteItem } satisfies Record<string, Handler>
