import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { change, entry, openSample, project, refusal, tileMap } from '../../../test/assistant'
import { useStore } from '../../store'
import type { Project } from '../../types'
import { setConfirm } from '../registry'
import { DELETABLE } from '../schemas'

beforeEach(() => {
  openSample()
  setConfirm(async () => true)
})
afterEach(() => setConfirm(null))

/** For each kind: the id of one in the story, and whether it is still there. */
const cases: Record<(typeof DELETABLE)[number], { id: (p: Project) => string; ids: (p: Project) => string[] }> = {
  entry: { id: (p) => p.entities[0].id, ids: (p) => p.entities.map((e) => e.id) },
  history: {
    id: () => entry('Sefa Marrow').history[0].id,
    ids: (p) => p.entities.flatMap((e) => e.history.map((x) => x.id)),
  },
  progress: {
    id: () => entry('Sefa Marrow').progression[0].id,
    ids: (p) => p.entities.flatMap((e) => e.progression.map((x) => x.id)),
  },
  event: { id: (p) => p.events[0].id, ids: (p) => p.events.map((e) => e.id) },
  lane: { id: (p) => p.lanes[0].id, ids: (p) => p.lanes.map((l) => l.id) },
  arc: { id: (p) => p.arcs[0].id, ids: (p) => p.arcs.map((a) => a.id) },
  beat: { id: (p) => p.arcs[0].beats[0].id, ids: (p) => p.arcs.flatMap((a) => a.beats.map((b) => b.id)) },
  plant: { id: (p) => p.plants[0].id, ids: (p) => p.plants.map((x) => x.id) },
  board: { id: (p) => p.boards[0].id, ids: (p) => p.boards.map((b) => b.id) },
  card: { id: (p) => p.boards[0].cards[0].id, ids: (p) => p.boards.flatMap((b) => b.cards.map((c) => c.id)) },
  thread: { id: (p) => p.boards[0].threads[0].id, ids: (p) => p.boards.flatMap((b) => b.threads.map((t) => t.id)) },
  map: { id: (p) => p.maps[0].id, ids: (p) => p.maps.map((m) => m.id) },
  journey: { id: () => tileMap().journeys[0].id, ids: (p) => p.maps.flatMap((m) => m.journeys.map((j) => j.id)) },
  chapter: { id: (p) => p.chapters.at(-1)!.id, ids: (p) => p.chapters.map((c) => c.id) },
}

describe('delete_item', () => {
  it.each(DELETABLE)('deletes a %s once confirmed, and reverting brings it back', async (type) => {
    // A second board, an empty chapter and a history record, so that each kind has one that may go.
    useStore.getState().update((d) => {
      d.entities.find((e) => e.name === 'Sefa Marrow')!.history.push({ id: 'hs_1', chapterId: d.chapters[0].id })
      d.boards.push({ id: 'brd_2', name: 'Spare', cards: [], threads: [] })
      d.chapters.push({ ...d.chapters[0], id: 'ch_empty', title: 'Empty', body: '', synopsis: '', snapshots: [] })
    })
    if (type === 'chapter') expect(project().chapters.at(-1)!.id).toBe('ch_empty')
    const id = cases[type].id(project())
    const before = cases[type].ids(project())
    await change('delete_item', { type, id })
    expect(cases[type].ids(project())).not.toContain(id)
    const [activity] = useStore.getState().activity
    expect(activity.summary).toMatch(/^Deleted /)
    expect(useStore.getState().revertAssistant(activity.id)).toEqual({ ok: true, conflicts: [] })
    expect(cases[type].ids(project())).toEqual(before)
  })

  it.each(DELETABLE)('refuses a %s that does not exist', async (type) => {
    expect(await refusal('delete_item', { type, id: 'nope' })).toContain('with id "nope"')
  })

  it('never deletes a chapter holding the writer’s words', async () => {
    const [written] = project().chapters
    expect(await refusal('delete_item', { type: 'chapter', id: written.id })).toContain('writer’s words')
    useStore.getState().update((d) => {
      d.chapters.push({ ...written, id: 'ch_a', body: '', synopsis: 'Planned.', snapshots: [] })
      d.chapters.push({
        ...written,
        id: 'ch_b',
        body: '',
        synopsis: '',
        snapshots: [{ id: 's', at: 0, label: '', body: 'Old text' }],
      })
    })
    for (const id of ['ch_a', 'ch_b'])
      expect(await refusal('delete_item', { type: 'chapter', id })).toContain('writer’s words')
  })

  it('keeps the last board', async () => {
    expect(await refusal('delete_item', { type: 'board', id: project().boards[0].id })).toContain('at least one board')
  })
})
