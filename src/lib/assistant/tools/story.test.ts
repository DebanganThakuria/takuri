import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { call, chapter, entry, openSample, project, readRefusal, tileMap } from '../../../test/assistant'
import { orderedChapters } from '../../model'
import { useStore } from '../../store'
import { forgetSelection, noteSelection } from '../../writerSelection'

beforeEach(() => void openSample())

const first = () => orderedChapters(project())[0]

describe('get_story', () => {
  it('gives the story id, volumes, calendar, power systems and counts', async () => {
    const story = await call<any>('get_story')
    expect(story).toMatchObject({ storyId: project().id, title: 'The Ashen Crown', calendar: { unit: 'Year' } })
    expect(story.volumes.map((v: any) => v.chapters)).toEqual([5, 1])
    expect(story.powerSystems[0].tiers[1]).toMatchObject({ index: 1, name: 'Flicker' })
    expect(story.counts.chapters).toBe(6)
  })
})

describe('list_chapters', () => {
  it('lists chapters in reading order with names beside ids', async () => {
    const povId = entry('Sefa Marrow').id
    useStore.getState().update((d) => void (d.chapters.find((c) => c.id === first().id)!.povId = povId))
    const { chapters, total, nextCursor } = await call<any>('list_chapters')
    expect(total).toBe(6)
    expect(nextCursor).toBeUndefined()
    expect(chapters[0]).toMatchObject({ number: 1, chapterId: first().id, povId, pov: 'Sefa Marrow' })
    expect(chapters[0]).not.toHaveProperty('text')
  })

  it('can list one volume, keeping the numbers of the whole book', async () => {
    const { chapters } = await call<any>('list_chapters', { volumeId: project().volumes[1].id })
    expect(chapters.map((c: any) => c.number)).toEqual([6])
    expect(await readRefusal('list_chapters', { volumeId: 'vol_x' })).toContain('no volume with id "vol_x"')
  })

  it('pages, and refuses a cursor it did not give', async () => {
    useStore.getState().update((d) => {
      for (let i = 0; i < 120; i++) d.chapters.push({ ...d.chapters[0], id: `ch_${i}`, order: 10 + i })
    })
    const one = await call<any>('list_chapters')
    expect(one.chapters).toHaveLength(100)
    const two = await call<any>('list_chapters', { cursor: one.nextCursor })
    expect(two.chapters).toHaveLength(26)
    expect(two.nextCursor).toBeUndefined()
    expect(await readRefusal('list_chapters', { cursor: 'abc' })).toContain('cursor is not valid')
    expect(await readRefusal('list_chapters', { cursor: '9999' })).toContain('cursor is not valid')
  })
})

describe('read_chapter', () => {
  it('returns the text in pages that join back up', async () => {
    const body = 'word '.repeat(5000)
    useStore.getState().update((d) => void (d.chapters[0].body = body))
    const chapterId = project().chapters[0].id
    const one = await call<any>('read_chapter', { chapterId })
    const two = await call<any>('read_chapter', { chapterId, cursor: one.nextCursor })
    expect(one.text.length).toBe(12_000)
    expect(one.text + two.text + (await call<any>('read_chapter', { chapterId, cursor: two.nextCursor })).text).toBe(
      body,
    )
    expect(one.words).toBe(5000)
  })

  it('refuses an unknown chapter', async () => {
    expect(await readRefusal('read_chapter', { chapterId: 'ch_x' })).toContain('Take the id from list_chapters')
  })
})

describe('search_chapters', () => {
  it('finds words in any case with their surroundings', async () => {
    const { matches, total } = await call<any>('search_chapters', { query: 'SEFA' })
    expect(total).toBeGreaterThan(0)
    const [m] = matches
    expect(m.excerpt.toLowerCase()).toContain('sefa')
    const c = project().chapters.find((x) => x.id === m.chapterId)!
    expect(c.body.slice(m.offset, m.offset + 4).toLowerCase()).toBe('sefa')
  })

  it('takes the query literally and needs two characters', async () => {
    expect((await call<any>('search_chapters', { query: '[a-z]+' })).total).toBe(0)
    expect(await readRefusal('search_chapters', { query: 'a' })).toContain('at least 2')
  })
})

/** Shows the screen at `hash` and asks where the writer is. */
const visit = async (hash: string) => {
  window.location.hash = hash
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  return call<any>('get_writer_place')
}

describe('get_writer_place', () => {
  afterEach(async () => void (await visit('#/')))

  it('says which chapter is open and what is selected', async () => {
    const c = chapter('The Girl Who Forgot Her Mother')
    const text = c.body.slice(10, 30)
    noteSelection({ docId: c.id, from: 10, to: 30, text })
    const place = await visit(`#/write/${c.id}`)
    expect(place).toMatchObject({
      storyId: project().id,
      screen: 'write',
      chapter: { chapterId: c.id, title: c.title },
      selection: { text, from: 10, to: 30, truncated: false, textBefore: c.body.slice(0, 10) },
    })
    forgetSelection(c.id)
    expect((await call<any>('get_writer_place')).selection).toBeUndefined()
  })

  it('does not report a selection from another document', async () => {
    noteSelection({ docId: 'ch_other', from: 0, to: 1, text: 'x' })
    const place = await visit(`#/write/${first().id}`)
    expect(place.selection).toBeUndefined()
    forgetSelection('ch_other')
  })

  it('says which entry, map or board is open', async () => {
    const e = entry('Sefa Marrow')
    expect(await visit(`#/codex/character/${e.id}`)).toMatchObject({ entry: { entryId: e.id, name: e.name } })
    expect(await visit('#/atlas')).toMatchObject({ screen: 'atlas', mapId: tileMap().id })
    expect(await visit('#/board')).toMatchObject({ boardId: project().boards[0].id })
    expect(await visit('#/')).toEqual({ storyId: project().id, screen: 'home' })
  })
})
