import { beforeEach, describe, expect, it } from 'vitest'
import { chapter, change, entry, openSample, project, refusal } from '../../../test/assistant'
import { useStore } from '../../store'

beforeEach(() => void openSample())

const target = () => chapter('Lanterns at Dusk')

describe('create_volume', () => {
  it('adds a volume after the last one', async () => {
    const { volumeId } = await change<any>('create_volume', { title: 'Volume Three' })
    expect(project().volumes.at(-1)).toEqual({ id: volumeId, title: 'Volume Three', order: 2 })
    expect(useStore.getState().activity[0].summary).toBe('Added the volume Volume Three')
    expect(useStore.getState().past).toEqual([])
  })

  it('needs a title', async () => {
    expect(await refusal('create_volume', {})).toContain('title is required')
    expect(await refusal('create_volume', { title: '' })).toContain('at least 1')
  })
})

describe('create_chapter', () => {
  it('adds an empty chapter at the end of the last volume', async () => {
    const povId = entry('Sefa Marrow').id
    const { chapterId } = await change<any>('create_chapter', {
      title: 'Ash and Salt',
      status: 'outline',
      povId,
      releaseDate: '2027-01-05',
      wordGoal: 3000,
    })
    expect(project().chapters.find((c) => c.id === chapterId)).toMatchObject({
      title: 'Ash and Salt',
      volumeId: project().volumes[1].id,
      order: 1,
      status: 'outline',
      body: '',
      synopsis: '',
      povId,
      releaseDate: '2027-01-05',
      wordGoal: 3000,
    })
  })

  it('makes the first volume when there is none', async () => {
    useStore.getState().update((d) => {
      d.volumes = []
      d.chapters = []
    })
    await change('create_chapter')
    expect(project().volumes.map((v) => v.title)).toEqual(['Volume One'])
    expect(project().chapters[0]).toMatchObject({ title: 'Chapter 1', status: 'idea' })
  })

  it('cannot be given text, a synopsis or a written status', async () => {
    expect(await refusal('create_chapter', { body: 'Once' })).toContain('not a known property')
    expect(await refusal('create_chapter', { synopsis: 'Once' })).toContain('not a known property')
    expect(await refusal('create_chapter', { status: 'draft' })).toContain('must be one of')
  })

  it('checks the volume and point of view', async () => {
    expect(await refusal('create_chapter', { volumeId: 'vol_x' })).toContain('no volume')
    expect(await refusal('create_chapter', { povId: 'ent_x' })).toContain('no codex entry')
    expect(await refusal('create_chapter', { povId: entry('Emberfall').id })).toContain('must be a character')
  })
})

describe('update_chapter', () => {
  it('sets and clears details, leaving the writer’s words', async () => {
    const before = target()
    const povId = entry('Sefa Marrow').id
    await change('update_chapter', { chapterId: before.id, status: 'final', povId, wordGoal: 10 })
    expect(target()).toMatchObject({ status: 'final', povId, wordGoal: 10, body: before.body, title: before.title })
    await change('update_chapter', { chapterId: before.id, povId: '', wordGoal: 0, releaseDate: '' })
    expect(target().povId).toBeUndefined()
    expect(target().wordGoal).toBeUndefined()
    expect(target().releaseDate).toBeUndefined()
  })

  it('says when nothing changed', async () => {
    const c = target()
    expect(await change('update_chapter', { chapterId: c.id, status: c.status })).toMatchObject({ changed: false })
    expect(useStore.getState().activity).toEqual([])
  })

  it('refuses titles, synopses, missing details and unknown chapters', async () => {
    const chapterId = target().id
    expect(await refusal('update_chapter', { chapterId, title: 'New' })).toContain('not a known property')
    expect(await refusal('update_chapter', { chapterId, synopsis: 'New' })).toContain('not a known property')
    expect(await refusal('update_chapter', { chapterId })).toContain('Give at least one')
    expect(await refusal('update_chapter', { chapterId, releaseDate: 'soon' })).toContain('must match')
    expect(await refusal('update_chapter', { chapterId: 'ch_x', status: 'final' })).toContain('no chapter')
  })
})
