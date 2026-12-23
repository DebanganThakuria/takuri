import { beforeEach, describe, expect, it } from 'vitest'
import { call, change, chapter, entry, openSample, project, readRefusal, refusal } from '../../../test/assistant'
import { useStore } from '../../store'

beforeEach(() => void openSample())

const first = () => chapter('The Girl Who Forgot Her Mother').id
const third = () => chapter('Trial of Ash').id
const id = (name: string) => entry(name).id

const crownName = () => project().entities.find((e) => e.kind === 'item')!.name

/** Sefa in Emberfall from the first chapter, in Saltmere from the third, and the crown with her. */
const recordSample = () =>
  change<{ recordIds: string[] }>('record_history', {
    records: [
      { entryId: id('Sefa Marrow'), chapterId: first(), placeId: id('Emberfall'), date: 318 },
      { entryId: id('Sefa Marrow'), chapterId: third(), placeId: id('Saltmere Marshes') },
      { entryId: id(crownName()), chapterId: first(), holderId: id('Sefa Marrow'), note: 'Found' },
    ],
  })

describe('record_history', () => {
  it('records several as one change, read back by get_entry', async () => {
    const { recordIds } = await recordSample()
    expect(recordIds).toHaveLength(3)
    expect(useStore.getState().activity).toHaveLength(1)
    expect(useStore.getState().activity[0].summary).toBe('Recorded 3 moves of 2 entries')
    const { history } = await call<any>('get_entry', { entryId: id('Sefa Marrow') })
    expect(history).toMatchObject([
      { recordId: recordIds[0], number: 1, place: 'Emberfall', date: 318 },
      { recordId: recordIds[1], number: 3, place: 'Saltmere Marshes' },
    ])
    useStore.getState().revertAssistant(useStore.getState().activity[0].id)
    expect(entry('Sefa Marrow').history).toEqual([])
  })

  it('changes a record, clearing what an empty value says', async () => {
    const { recordIds } = await recordSample()
    await change('record_history', {
      records: [
        { entryId: id(crownName()), recordId: recordIds[2], lost: true, date: 5 },
        { entryId: id('Sefa Marrow'), recordId: recordIds[0], placeId: '', date: null },
      ],
    })
    expect(entry(crownName()).history[0]).toMatchObject({ lost: true, holderId: undefined, note: 'Found' })
    expect(entry('Sefa Marrow').history[0]).toMatchObject({ placeId: undefined, date: undefined })
    await change('record_history', {
      records: [{ entryId: id(crownName()), recordId: recordIds[2], holderId: id('Emberfall') }],
    })
    expect(entry(crownName()).history[0]).toMatchObject({ holderId: id('Emberfall'), lost: undefined })
  })

  it('refuses what does not fit, changing nothing', async () => {
    const sefa = { entryId: id('Sefa Marrow'), chapterId: first() }
    const crown = { entryId: id(crownName()), chapterId: first() }
    const refused: [object, RegExp][] = [
      [{ ...sefa, holderId: id('Oduya Kest') }, /is a character/],
      [{ ...sefa, placeId: id('Oduya Kest') }, /placed in a location/],
      [sefa, /needs placeId/],
      [{ entryId: sefa.entryId, placeId: id('Emberfall') }, /needs the chapterId/],
      [{ ...sefa, placeId: 'nope' }, /no codex entry/],
      [{ ...sefa, chapterId: 'nope', placeId: '' }, /no chapter/],
      [{ ...crown, placeId: id('Emberfall') }, /is an item/],
      [{ ...crown, holderId: id(crownName()) }, /a holder is a character/],
      [{ ...crown, holderId: id('Emberfall'), lost: true }, /not both/],
      [crown, /needs holderId/],
      [{ ...sefa, recordId: 'nope' }, /no history record/],
      [{ entryId: id('Emberfall'), chapterId: first(), placeId: '' }, /only characters and items/],
    ]
    for (const [record, why] of refused) expect(await refusal('record_history', { records: [record] })).toMatch(why)
    const half = [{ ...sefa, placeId: id('Emberfall') }, sefa]
    expect(await refusal('record_history', { records: half })).toMatch(/needs placeId/)
  })
})

/** The answer for a chapter, by name. */
const at = async (chapterId: string) =>
  new Map<string, any>((await call<any>('where_is_everyone', { chapterId })).entries.map((e: any) => [e.name, e]))

describe('where_is_everyone', () => {
  it('answers for a chapter, carrying items with their holders', async () => {
    await recordSample()
    const early = await at(chapter('Lanterns at Dusk').id)
    expect(early.get('Sefa Marrow')).toMatchObject({ at: 'place', place: 'Emberfall', since: { number: 1 } })
    expect(early.get(crownName())).toMatchObject({ at: 'holder', holder: 'Sefa Marrow', place: 'Emberfall' })
    expect((await at(third())).get(crownName())).toMatchObject({ place: 'Saltmere Marshes' })
    expect(early.get('Oduya Kest')).toMatchObject({ at: 'unknown' })
    expect(await readRefusal('where_is_everyone', { chapterId: 'x' })).toContain('no chapter')
  })
})
