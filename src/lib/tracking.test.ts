import { beforeEach, describe, expect, it } from 'vitest'
import { addChapter, addVolume, blankProject, deleteChapter, deleteEntity } from './actions'
import { newEntity } from './model'
import { useStore } from './store'
import type { Entity, HistoryRecord } from './types'
import { describeState, everyoneAt, historyInOrder, latestRecord, stateAt } from './tracking'

const S = () => useStore.getState()
const project = () => S().project!
const entry = (name: string) => project().entities.find((e) => e.name === name)!
const chapters: string[] = []

const record = (chapter: number, rest: Partial<HistoryRecord>): HistoryRecord => ({
  id: `hs_${chapter}_${JSON.stringify(rest)}`,
  chapterId: chapters[chapter],
  ...rest,
})

/** Three chapters in two volumes, two places, two characters, a faction and an item. */
beforeEach(() => {
  useStore.setState({ project: blankProject('T'), past: [], future: [], activity: [] })
  const two = addVolume('Two')
  const third = addChapter(two.id, 'Three')
  const second = addChapter(project().volumes[0].id, 'Two')
  chapters.splice(0, chapters.length, project().chapters[0].id, second.id, third.id)
  S().update((d) => {
    const ids = [
      ['location', 'Keep'],
      ['location', 'Fen'],
      ['character', 'Ilsa'],
      ['character', 'Bram'],
      ['faction', 'Guild'],
      ['item', 'Lamp'],
    ] as const
    for (const [kind, name] of ids) d.entities.push({ ...newEntity(kind, name), id: name })
  })
  S().update((d) => {
    const set = (name: string, history: HistoryRecord[]) => (d.entities.find((e) => e.id === name)!.history = history)
    set('Ilsa', [record(1, { placeId: 'Keep' }), record(2, { placeId: 'Fen' })])
    set('Lamp', [record(0, { holderId: 'Guild' }), record(1, { holderId: 'Ilsa' })])
  })
})

const at = (name: string, chapter: number) => stateAt(project(), entry(name), chapters[chapter])
const said = (name: string, chapter: number) => describeState(project(), entry(name), at(name, chapter))

describe('the state at a chapter', () => {
  it('follows reading order across volumes and knows nothing before the first record', () => {
    expect([0, 1, 2].map((i) => said('Ilsa', i))).toEqual([undefined, 'In Keep', 'In Fen'])
    expect(at('Ilsa', 0)).toEqual({ at: 'unknown' })
    expect(at('Bram', 2)).toEqual({ at: 'unknown' })
  })

  it('takes the last noted of two records in one chapter', () => {
    S().update((d) => void d.entities.find((e) => e.id === 'Ilsa')!.history.push(record(2, { placeId: 'Keep' })))
    expect(said('Ilsa', 2)).toBe('In Keep')
  })

  it('puts an item a character holds where the character is, without storing it', () => {
    expect(at('Lamp', 0)).toMatchObject({ at: 'holder', holderId: 'Guild', placeId: undefined })
    expect(at('Lamp', 1)).toMatchObject({ at: 'holder', holderId: 'Ilsa', placeId: 'Keep' })
    expect(at('Lamp', 2)).toMatchObject({ at: 'holder', holderId: 'Ilsa', placeId: 'Fen' })
    expect(entry('Lamp').history.every((r) => r.placeId === undefined)).toBe(true)
  })

  it('knows an item lying in a place, a lost one, and a record that says nobody knows', () => {
    S().update((d) => {
      d.entities.find((e) => e.id === 'Lamp')!.history.push(record(2, { holderId: 'Fen' }))
      d.entities.find((e) => e.id === 'Ilsa')!.history.push(record(2, {}))
    })
    expect(said('Lamp', 2)).toBe('Lies in Fen')
    expect(at('Ilsa', 2)).toMatchObject({ at: 'unknown', record: { chapterId: chapters[2] } })
    S().update((d) => void d.entities.find((e) => e.id === 'Lamp')!.history.push(record(2, { lost: true })))
    expect(said('Lamp', 2)).toBe('Lost')
  })

  it('says so when the place or holder is deleted, and recovers when the delete is undone', () => {
    deleteEntity('Fen')
    expect(said('Ilsa', 2)).toBe('In a place no longer in the codex')
    deleteEntity('Ilsa')
    expect(said('Lamp', 1)).toBe('Held by someone no longer in the codex')
    expect(entry('Lamp').history).toHaveLength(2)
    S().undo()
    S().undo()
    expect([said('Ilsa', 2), said('Lamp', 2)]).toEqual(['In Fen', 'Held by Ilsa'])
  })

  it('keeps the records of a deleted chapter, last and saying nothing', () => {
    deleteChapter(chapters[1])
    const rows = historyInOrder(project(), entry('Ilsa'))
    expect(rows.map((r) => [r.record.chapterId, r.position])).toEqual([
      [chapters[2], 1],
      [chapters[1], undefined],
    ])
    expect(stateAt(project(), entry('Lamp'), chapters[2])).toMatchObject({ holderId: 'Guild' })
    S().undo()
    expect(said('Lamp', 2)).toBe('Held by Ilsa')
  })

  it('follows chapters that are moved', () => {
    S().update((d) => {
      const [a, b] = [1, 2].map((i) => d.chapters.find((c) => c.id === chapters[i])!)
      Object.assign(a, { volumeId: b.volumeId, order: 1 })
    })
    expect(stateAt(project(), entry('Ilsa'), chapters[2])).toMatchObject({ placeId: 'Fen' })
    expect(stateAt(project(), entry('Ilsa'), chapters[1])).toMatchObject({ placeId: 'Keep' })
    expect(latestRecord(project(), entry('Ilsa'))!.placeId).toBe('Keep')
  })

  it('answers for every character and item, by name', () => {
    expect(everyoneAt(project(), chapters[1]).map((x) => [x.entity.name, x.state.at])).toEqual([
      ['Bram', 'unknown'],
      ['Ilsa', 'place'],
      ['Lamp', 'holder'],
    ])
    expect(everyoneAt(project(), 'nothing').every((x) => x.state.at === 'unknown')).toBe(true)
  })

  it('ignores an entry without any history', () => {
    const bare: Entity = newEntity('item', 'Ring')
    expect(latestRecord(project(), bare)).toBeUndefined()
    expect(historyInOrder(project(), bare)).toEqual([])
  })
})
