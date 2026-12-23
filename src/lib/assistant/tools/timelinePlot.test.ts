import { beforeEach, describe, expect, it } from 'vitest'
import { call, chapter, change, entry, openSample, project, readRefusal, refusal } from '../../../test/assistant'
import { useStore } from '../../store'

beforeEach(() => void openSample())

describe('get_timeline', () => {
  it('gives lanes, eras and events in time order', async () => {
    const data = await call<any>('get_timeline')
    expect(data.lanes.map((l: any) => l.name)).toContain('The world')
    expect(data.eras).toHaveLength(2)
    const starts = data.events.map((e: any) => e.start)
    expect(starts).toEqual(starts.toSorted((a: number, b: number) => a - b))
  })

  it('filters by lane, entry and chapter', async () => {
    const sefa = entry('Sefa Marrow').id
    const chapterId = chapter('Trial of Ash').id
    const laneId = project().lanes[0].id
    const mine = await call<any>('get_timeline', { entryId: sefa, chapterId })
    expect(mine.events.map((e: any) => e.title)).toEqual(['Trial of Ash'])
    expect(mine.events[0].entries).toContainEqual({ entryId: sefa, name: 'Sefa Marrow' })
    const lane = await call<any>('get_timeline', { laneId })
    expect(lane.events.every((e: any) => e.laneId === laneId)).toBe(true)
    for (const bad of [{ laneId: 'x' }, { entryId: 'x' }, { chapterId: 'x' }])
      expect(await readRefusal('get_timeline', bad)).toContain('with id "x"')
  })
})

describe('save_lane', () => {
  it('creates and changes a lane', async () => {
    const { laneId } = await change<any>('save_lane', { name: 'Tamsin' })
    await change('save_lane', { laneId, color: '#123456' })
    expect(project().lanes.at(-1)).toEqual({ id: laneId, name: 'Tamsin', color: '#123456' })
    expect(await refusal('save_lane', {})).toContain('needs a name')
    expect(await refusal('save_lane', { laneId: 'x' })).toContain('no timeline lane')
  })
})

describe('save_event', () => {
  it('creates, changes and ends an event', async () => {
    const laneId = project().lanes[0].id
    const { eventId } = await change<any>('save_event', { title: 'Flood', start: 310, laneId })
    const made = () => project().events.find((e) => e.id === eventId)!
    expect(made()).toMatchObject({ title: 'Flood', start: 310, laneId, entityIds: [], summary: '' })
    const entryIds = [entry('Emberfall').id]
    const chapterId = chapter('Saltmere').id
    await change('save_event', { eventId, end: 312.5, entryIds, chapterId, summary: 'Water.' })
    expect(made()).toMatchObject({ end: 312.5, entityIds: entryIds, chapterId, summary: 'Water.' })
    await change('save_event', { eventId, end: null, chapterId: '' })
    expect(made().end).toBeUndefined()
    expect(made().chapterId).toBeUndefined()
  })

  it('refuses a partial new event, bad references and an end before the start', async () => {
    const laneId = project().lanes[0].id
    const eventId = project().events[0].id
    expect(await refusal('save_event', { title: 'X' })).toContain('needs a title, a start and a laneId')
    expect(await refusal('save_event', { title: 'X', start: 1, laneId: 'x' })).toContain('no timeline lane')
    expect(await refusal('save_event', { eventId: 'x' })).toContain('no timeline event')
    expect(await refusal('save_event', { eventId, chapterId: 'x' })).toContain('no chapter')
    expect(await refusal('save_event', { eventId, entryIds: ['x'] })).toContain('no codex entry')
    expect(await refusal('save_event', { title: 'X', start: 5, end: 4, laneId })).toContain('cannot end')
    expect(await refusal('save_event', { eventId, end: 1 })).toContain('cannot end')
  })
})

describe('get_plot', () => {
  it('reads arcs or plants', async () => {
    const { arcs } = await call<any>('get_plot', { section: 'arcs' })
    expect(arcs[0].beats[0]).toMatchObject({ done: true, title: 'Burns something precious to survive' })
    const { plants } = await call<any>('get_plot', { section: 'plants' })
    expect(plants.map((p: any) => p.waiting)).toEqual([true, true, false])
    expect(await readRefusal('get_plot', {})).toContain('section is required')
  })
})

describe('save_arc', () => {
  it('creates an arc with beats, then changes and adds to them', async () => {
    const made = await change<any>('save_arc', { name: 'The flood', beats: [{ title: 'Rain' }] })
    const arc = () => project().arcs.find((a) => a.id === made.arcId)!
    const chapterId = chapter('Saltmere').id
    await change('save_arc', {
      arcId: made.arcId,
      summary: 'Water rises.',
      beats: [{ beatId: made.beatIds[0], done: true, chapterId }, { title: 'Dam breaks' }],
    })
    expect(arc().summary).toBe('Water rises.')
    expect(arc().beats.map((b) => [b.title, b.done, b.chapterId])).toEqual([
      ['Rain', true, chapterId],
      ['Dam breaks', false, undefined],
    ])
    await change('save_arc', { arcId: made.arcId, beats: [{ beatId: made.beatIds[0], chapterId: '' }] })
    expect(arc().beats[0].chapterId).toBeUndefined()
    useStore.getState().revertAssistant(useStore.getState().activity[0].id)
    expect(arc().beats[0].chapterId).toBe(chapterId)
  })

  it('refuses missing names and foreign beats', async () => {
    const [one, two] = project().arcs
    expect(await refusal('save_arc', {})).toContain('needs a name')
    expect(await refusal('save_arc', { arcId: 'x' })).toContain('no story arc')
    expect(await refusal('save_arc', { arcId: one.id, beats: [{ beatId: two.beats[0].id }] })).toContain(
      'no beat of this arc',
    )
    expect(await refusal('save_arc', { arcId: one.id, beats: [{}] })).toContain('needs a title')
    expect(await refusal('save_arc', { arcId: one.id, beats: [{ title: 'T', chapterId: 'x' }] })).toContain(
      'no chapter',
    )
  })
})

describe('save_plant', () => {
  it('creates a plant and pays it off', async () => {
    const { plantId } = await change<any>('save_plant', { title: 'A key', plantedIn: chapter('Saltmere').id })
    const made = () => project().plants.find((x) => x.id === plantId)!
    await change('save_plant', { plantId, paidIn: chapter('Trial of Ash').id, importance: 'minor', note: 'Opens.' })
    expect(made()).toMatchObject({ title: 'A key', importance: 'minor', note: 'Opens.' })
    await change('save_plant', { plantId, plantedIn: '', paidIn: '' })
    expect(made().plantedIn).toBeUndefined()
    expect(made().paidIn).toBeUndefined()
    expect(await refusal('save_plant', {})).toContain('needs a title')
    expect(await refusal('save_plant', { plantId: 'x' })).toContain('no plant')
    expect(await refusal('save_plant', { plantId, paidIn: 'x' })).toContain('no chapter')
  })
})
