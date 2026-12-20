import { beforeEach, describe, expect, it } from 'vitest'
import { countWords, slugify, smarten, initials, clamp, plural } from './util'
import { blankProject, chapterNumber, findEntityByName, mentionsIn, orderedChapters } from './actions'
import { sampleProject } from './sample'
import { renderMarkdown } from './md'
import { chapterContext, entityContext } from './ai'
import { generateNames, NAME_STYLES, type NameStyle } from './names'
import { DEFAULT_SETTINGS, loadSettings, useStore } from './store'
import { resetLibrary } from './storage/state'
import { MemDir } from '../test/memfs'

describe('util', () => {
  it('counts words in prose and ignores markup', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('The ash came down like snow.')).toBe(6)
    expect(countWords('## Heading\n\n**Bold** _it_ [[Sefa Marrow|Sefa]] went.')).toBe(5)
    expect(countWords('She didn’t say who.')).toBe(4)
    expect(countWords('```\ncode block words\n```\nreal words')).toBe(2)
    expect(countWords('Café naïve 東京')).toBe(3)
  })
  it('slugifies titles safely', () => {
    expect(slugify('The Girl Who Forgot Her Mother')).toBe('the-girl-who-forgot-her-mother')
    expect(slugify('  Café / Naïve?!  ')).toBe('cafe-naive')
    expect(slugify('???')).toBe('untitled')
    expect(slugify('a'.repeat(200)).length).toBeLessThanOrEqual(60)
  })
  it('turns straight quotes into curly ones', () => {
    expect(smarten(`"Wait," she said. It's late.`)).toBe('“Wait,” she said. It’s late.')
    expect(smarten(`'Hi'`)).toBe('‘Hi’')
  })
  it('has small helpers that behave', () => {
    expect(initials('Sefa Marrow')).toBe('SM')
    expect(initials('Oduya')).toBe('OD')
    expect(initials('  ')).toBe('?')
    expect(clamp(5, 0, 3)).toBe(3)
    expect(plural(1, 'chapter')).toBe('1 chapter')
    expect(plural(2, 'chapter')).toBe('2 chapters')
  })
})

describe('sample project', () => {
  const p = sampleProject()
  it('is internally consistent', () => {
    const ids = new Set(p.entities.map((e) => e.id))
    for (const e of p.entities) if (e.parentId) expect(ids.has(e.parentId)).toBe(true)
    for (const b of p.boards) {
      const cards = new Set(b.cards.map((c) => c.id))
      for (const t of b.threads) {
        expect(cards.has(t.from)).toBe(true)
        expect(cards.has(t.to)).toBe(true)
      }
    }
    for (const ev of p.events) expect(p.lanes.some((l) => l.id === ev.laneId)).toBe(true)
    const map = p.maps[0]
    if (map.kind !== 'tiles') throw new Error('sample map should be a tile map')
    for (const pl of map.places) expect(ids.has(pl.locationId)).toBe(true)
    for (const j of map.journeys) for (const s of j.stops) expect(map.places.some((x) => x.locationId === s)).toBe(true)
    expect(p.chapters[0].body).toContain('“') // curly quotes in sample prose
  })
  it('orders chapters by volume then position', () => {
    const titles = orderedChapters(p).map((c) => c.title)
    expect(titles[0]).toBe('The Girl Who Forgot Her Mother')
    expect(titles[titles.length - 1]).toBe('What the Fire Keeps')
    expect(chapterNumber(p, p.chapters[0].id)).toBe(1)
  })
  it('finds codex entries by name, alias and mention', () => {
    expect(findEntityByName(p, 'sefa')?.name).toBe('Sefa Marrow')
    expect(findEntityByName(p, 'the Archivist')?.name).toBe('Oduya Kest')
    const cast = mentionsIn(p, p.chapters[0].body).map((e) => e.name)
    expect(cast).toEqual(expect.arrayContaining(['Oduya Kest', 'Order of the Lantern', 'Emberfall', 'Tamsin Reed']))
    // Word boundaries: "Sefa" must not match inside another word.
    expect(mentionsIn(p, 'Sefarine walked').some((e) => e.name === 'Sefa Marrow')).toBe(false)
  })
})

describe('markdown and AI context', () => {
  const p = sampleProject()
  it('renders wiki links and strips dangerous HTML', () => {
    const html = renderMarkdown(
      'Hello [[Sefa]] and [[Nobody]]. <img src=x onerror="alert(1)"><script>alert(1)</script>',
      p,
    )
    expect(html).toContain('class="wikilink"')
    expect(html).toContain('wikilink missing')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<script')
  })
  it('styles TODO notes and hides comments', () => {
    const html = renderMarkdown('> TODO: plant the finger\n\nText %% hidden %% here.')
    expect(html).toContain('class="todo"')
    expect(html).not.toContain('hidden')
  })
  it('builds chapter context with cast and open foreshadowing', () => {
    const ctx = chapterContext(p, orderedChapters(p)[1].id)
    expect(ctx).toContain('## Previously')
    expect(ctx).toContain('Tamsin Reed')
    expect(ctx).toContain('Open foreshadowing')
    expect(ctx).toContain('## Chapter text')
  })
  it('builds codex context with relationships', () => {
    const sefa = p.entities.find((e) => e.name === 'Sefa Marrow')!
    const ctx = entityContext(p, sefa.id)
    expect(ctx).toContain('## Relationships')
    expect(ctx).toContain('mentors')
    expect(ctx).toContain('Kindling')
  })
})

describe('name generator', () => {
  it('produces distinct capitalised names in every style', () => {
    for (const s of Object.keys(NAME_STYLES) as NameStyle[]) {
      const names = generateNames(s, 10)
      expect(names.length).toBeGreaterThanOrEqual(8)
      for (const n of names) expect(n[0]).toBe(n[0].toUpperCase())
    }
    expect(generateNames('ember', 10, 'place').length).toBeGreaterThan(5)
  })
})

describe('store: edits, undo, persistence', () => {
  beforeEach(() => {
    resetLibrary(new MemDir('Takuri').handle as never)
    useStore.setState({ project: blankProject('Test'), past: [], future: [], lastTag: null, saveState: 'saved' })
  })
  it('coalesces fast typing with the same tag into one undo step', () => {
    const st = useStore.getState()
    for (let i = 0; i < 5; i++) st.update((d) => void (d.title = 'T' + i), 'title')
    expect(useStore.getState().past.length).toBe(1)
    useStore.getState().undo()
    expect(useStore.getState().project!.title).toBe('Test')
    useStore.getState().redo()
    expect(useStore.getState().project!.title).toBe('T4')
  })
  it('ignores updates that change nothing', () => {
    useStore.getState().update(() => {})
    expect(useStore.getState().past.length).toBe(0)
    expect(useStore.getState().saveState).toBe('saved')
  })
  it('saves to the cache and the folder, and reloads', async () => {
    const st = useStore.getState()
    const p = st.project!
    await st.addProject(p)
    st.update((d) => void (d.synopsis = 'Saved synopsis'))
    await useStore.getState().flush()
    expect(useStore.getState().saveState).toBe('saved')
    useStore.setState({ project: null })
    await useStore.getState().openProject(p.id)
    expect(useStore.getState().project!.synopsis).toBe('Saved synopsis')
    expect(useStore.getState().projects.some((x) => x.id === p.id)).toBe(true)
  })
  it('deleting the open project with unsaved edits keeps it deleted', async () => {
    const st = useStore.getState()
    const p = st.project!
    await st.addProject(p)
    await st.openProject(p.id)
    useStore.getState().update((d) => void (d.title = 'dirty'))
    await useStore.getState().deleteProject(p.id)
    await new Promise((r) => setTimeout(r, 900))
    await useStore.getState().flush()
    expect(useStore.getState().projects.some((x) => x.id === p.id)).toBe(false)
    expect(useStore.getState().project).toBe(null)
  })
})

describe('performance caches', () => {
  it('counts each chapter once and finds names in one pass', async () => {
    const { wordsOf, totalWords, scanMentions, mentionsOf } = await import('./cache')
    const p = sampleProject()
    const c = p.chapters[0]
    expect(wordsOf(c)).toBe(countWords(c.body))
    expect(totalWords(p.chapters)).toBe(p.chapters.reduce((n, x) => n + countWords(x.body), 0))
    const names = scanMentions(p.entities, 'Tam met Sefa near Emberfall; Sefarine did not.').map((e) => e.name)
    expect(names).toEqual(expect.arrayContaining(['Tamsin Reed', 'Sefa Marrow', 'Emberfall']))
    expect(names.filter((n) => n === 'Sefa Marrow').length).toBe(1)
    expect(mentionsOf(p, c)).toBe(mentionsOf(p, c)) // cached result
  })
  it('logs words written once per pause, without an extra undo step', async () => {
    const A = await import('./actions')
    const p = blankProject('Log')
    useStore.setState({ project: p, past: [], future: [], lastTag: null })
    const id = p.chapters[0].id
    A.setChapterBody(id, 'one two three')
    A.setChapterBody(id, 'one two three four five')
    expect(Object.values(useStore.getState().project!.writingLog).reduce((a, b) => a + b, 0)).toBe(0)
    A.flushWordLog()
    expect(Object.values(useStore.getState().project!.writingLog).reduce((a, b) => a + b, 0)).toBe(5)
    expect(useStore.getState().past.length).toBe(1)
  })
})

describe('settings', () => {
  it('drops unknown keys and values of the wrong type', () => {
    localStorage.setItem('takuri:settings', JSON.stringify({ theme: 'dusk', confirmDeletes: true, editorSize: 'huge' }))
    const s = loadSettings()
    expect(s.theme).toBe('dusk')
    expect(s.editorSize).toBe(DEFAULT_SETTINGS.editorSize)
    expect(s).not.toHaveProperty('confirmDeletes')
    localStorage.removeItem('takuri:settings')
  })
})
