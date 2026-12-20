import { beforeEach, describe, expect, it } from 'vitest'
import { blankProject, newChapter, newEntity, orderedChapters } from '../actions'
import { sampleProject } from '../sample'
import {
  AGENTS_MD,
  GENERATED_NOTE,
  chapterFile,
  filesToProject,
  manuscript,
  numberedTitle,
  parseFrontmatter,
  projectToFiles,
  projectToZip,
  readStory,
  recordPaths,
  storyBible,
  stripNotes,
  zipToFiles,
} from '../files'
import { useStore } from '../store'
import type { Project } from '../types'
import { legacyFiles } from '../../test/legacy'

const texts = (m: Map<string, string | Blob>) =>
  new Map([...m].filter(([, v]) => typeof v === 'string')) as Map<string, string>

/** The sample story with every kind of data filled in: snapshots, a cover and a portrait. */
function fullSample(): Project {
  const p = sampleProject()
  const c = p.chapters[0]
  c.snapshots = [
    { id: 'snap_b', at: Date.UTC(2026, 11, 13, 10, 42, 7), label: 'Before the rewrite', body: 'Old text.\n' },
    { id: 'snap_a', at: Date.UTC(2026, 11, 12, 9, 0, 0), label: '120 words', body: '' },
  ]
  p.cover = 'data:image/png;base64,iVBORw0KGgo='
  p.coverTheme = 'ember'
  p.entities[0].image = 'data:image/webp;base64,UklGRg=='
  p.volumes[0].collapsed = true
  return p
}

describe('format takuri/2', () => {
  let p: Project
  beforeEach(() => {
    p = fullSample()
  })

  it('lays the story out as Markdown files, one per record', () => {
    const files = projectToFiles(p)
    const keys = [...files.keys()]
    for (const f of ['story.md', 'writing-log.md', 'timeline.md', 'plot/plants.md', 'AGENTS.md', 'STORY-BIBLE.md'])
      expect(keys).toContain(f)
    expect(keys.filter((k) => k.startsWith('chapters/'))).toHaveLength(p.chapters.length)
    expect(keys.filter((k) => k.startsWith('codex/'))).toHaveLength(p.entities.length)
    expect(keys.filter((k) => k.startsWith('boards/'))).toHaveLength(p.boards.length)
    expect(keys.filter((k) => k.startsWith('plot/arcs/'))).toHaveLength(p.arcs.length)
    expect(keys.filter((k) => k.startsWith('maps/'))).toHaveLength(p.maps.length)
    expect(keys.filter((k) => k.startsWith('world/'))).toHaveLength(p.powerSystems.length)
    expect(keys).toContain(`snapshots/${p.chapters[0].id}/2026-12-13T10-42-07.md`)
    expect(keys.filter((k) => k.startsWith('assets/')).toSorted()).toEqual(
      ['assets/cover.png', `assets/${p.entities[0].id}.webp`].toSorted(),
    )
    expect(keys.some((k) => k.endsWith('.json'))).toBe(false)
    expect(keys.filter((k) => !k.startsWith('assets/')).every((k) => k.endsWith('.md'))).toBe(true)
    const story = parseFrontmatter(files.get('story.md') as string)
    expect(story.data).toMatchObject({ format: 'takuri/2', id: p.id, title: p.title })
    expect(story.body).toBe(p.synopsis)
    for (const [path, text] of texts(files)) {
      if (path === 'AGENTS.md' || path === 'STORY-BIBLE.md' || path === 'writing-log.md') continue
      const { data } = parseFrontmatter(text)
      if (!['story.md', 'timeline.md', 'plot/plants.md'].includes(path)) expect(data.id, path).toBeTruthy()
    }
  })

  it('round-trips the sample story with nothing lost', async () => {
    const back = await filesToProject(projectToFiles(p))
    expect(back).toEqual(p)
  })

  it('round-trips a blank story', async () => {
    const q = blankProject('Blank')
    expect(await filesToProject(projectToFiles(q))).toEqual(q)
  })

  it('round-trips through a zip', async () => {
    const back = await filesToProject(await zipToFiles(await projectToZip(p)))
    expect(back).toEqual(p)
  })

  it('writes the same files after reading them, so opening a story rewrites nothing', async () => {
    const files = projectToFiles(p)
    const again = projectToFiles(await filesToProject(files))
    for (const [path, text] of texts(files))
      if (!/^(story|writing-log)\.md$/.test(path)) expect(again.get(path), path).toBe(text)
  })

  it('keeps a fact that has a value but no name yet, and leaves out a blank row', async () => {
    p.entities[0].fields = [
      { key: 'Age', value: '27' },
      { key: '', value: 'typed before its name' },
      { key: '', value: '' },
    ]
    const back = await filesToProject(projectToFiles(p))
    expect(back.entities[0].fields).toEqual(p.entities[0].fields.slice(0, 2))
  })

  it('writes a tile map as a map file and an image map as front matter with its picture', async () => {
    const tiles = p.maps[0]
    const files = projectToFiles({
      ...p,
      maps: [
        tiles,
        {
          kind: 'image',
          id: 'map_old',
          name: 'Old',
          image: 'data:image/png;base64,iVBORw0KGgo=',
          pins: [],
          journeys: [],
        },
      ],
    })
    expect(files.get('maps/varrow.md')).toContain('tileset: paperhex')
    expect(files.get('maps/old.md')).toContain('kind: image')
    expect(files.has('assets/map_old.png')).toBe(true)
    const back = await filesToProject(files)
    expect(back.maps.map((m) => m.kind)).toEqual(['tiles', 'image'])
  })

  it('reports map file problems from a read without dropping the map', async () => {
    const files = projectToFiles(p)
    const text = (files.get('maps/varrow.md') as string).replace('sn sn', 'sn')
    files.set('maps/varrow.md', text)
    const r = await readStory(files)
    expect(r.project.maps).toHaveLength(1)
    expect(r.warnings.length).toBeGreaterThan(0)
    expect(r.warnings[0]).toMatch(/^maps\/varrow\.md, line \d+:/)
  })

  it('gives a tile map file without an id one, and keeps the rest of it', async () => {
    const files = projectToFiles(p)
    files.set('maps/varrow.md', (files.get('maps/varrow.md') as string).replace(/^id: .*\n/m, ''))
    const r = await readStory(files)
    expect(r.adopted.map((a) => a.path)).toEqual(['maps/varrow.md'])
    expect(r.project.maps[0].id).toBe(r.adopted[0].id)
    expect(r.project.maps[0]).toMatchObject({ kind: 'tiles', name: 'Varrow' })
  })

  it('writes generated files that say so in their first line', () => {
    const files = texts(projectToFiles(p))
    expect(files.get('AGENTS.md')!.split('\n')[0]).toBe(GENERATED_NOTE)
    expect(files.get('STORY-BIBLE.md')!.split('\n')[0]).toBe(GENERATED_NOTE)
    expect(parseFrontmatter(files.get('timeline.md')!).body.split('\n')[0]).toBe(GENERATED_NOTE)
    expect(AGENTS_MD).toContain('takuri/2')
    expect(AGENTS_MD).not.toContain('takuri.json')
  })

  it('ignores edits to generated parts when reading', async () => {
    const files = projectToFiles(p)
    files.set('STORY-BIBLE.md', 'rubbish')
    files.set('AGENTS.md', 'rubbish')
    const timeline = parseFrontmatter(files.get('timeline.md') as string)
    files.set('timeline.md', (files.get('timeline.md') as string).replace(timeline.body, 'Hand-written list.\n'))
    expect(await filesToProject(files)).toEqual(p)
  })

  it('keeps record order from story.md and puts unlisted records last', async () => {
    const files = texts(projectToFiles(p))
    files.set('codex/characters/zed.md', '---\nname: Zed\n---\n')
    const back = await filesToProject(files)
    expect(back.entities.map((e) => e.name).slice(0, -1)).toEqual(p.entities.map((e) => e.name))
    expect(back.entities.at(-1)!.name).toBe('Zed')
  })
})

describe('older and hand-made files', () => {
  it('reads a takuri.json folder (format takuri/1)', async () => {
    const p = sampleProject()
    const r = await readStory(legacyFiles(p))
    expect(r.legacy).toBe(true)
    const back = r.project
    expect(back.id).toBe(p.id)
    expect(back.chapters.map((c) => [c.id, c.title, c.body.trim(), c.povId])).toEqual(
      p.chapters.map((c) => [c.id, c.title, c.body.trim(), c.povId]),
    )
    expect(back.entities.map((e) => [e.id, e.name, e.parentId, e.memberIds ?? []])).toEqual(
      p.entities.map((e) => [e.id, e.name, e.parentId, e.memberIds ?? []]),
    )
    expect(back.boards).toEqual(p.boards)
    expect(back.events).toEqual(p.events)
    expect(back.arcs).toEqual(p.arcs)
    expect(back.plants).toEqual(p.plants)
    expect(back.powerSystems).toEqual(p.powerSystems)
  })

  it('still reads projects saved under the old name (skein.json)', async () => {
    const p = sampleProject()
    const back = await filesToProject(legacyFiles(p, 'skein.json'))
    expect(back.chapters).toHaveLength(p.chapters.length)
    expect(back.boards).toEqual(p.boards)
  })

  it('keeps snapshots from the cache when reading an older folder', async () => {
    const p = fullSample()
    const back = await filesToProject(legacyFiles(p), p)
    expect(back.chapters[0].snapshots).toEqual(p.chapters[0].snapshots)
  })

  it('adopts files without ids as new records, resolving names', async () => {
    const p = sampleProject()
    const files = texts(projectToFiles(p))
    files.set(
      'codex/characters/brannoc.md',
      '---\nname: Brannoc\nparent: Saltmere Marshes\nsummary: Ferryman\n---\n\nQuiet.\n',
    )
    files.set('chapters/01-09-ferry.md', '---\ntitle: The Ferry\npov: Sefa\n---\n\nSefa pays [[Brannoc]].\n')
    files.set('boards/ideas.md', '---\nname: Ideas\n---\n')
    const r = await readStory(files, { base: p })
    const br = r.project.entities.find((e) => e.name === 'Brannoc')!
    expect(br.id).toBeTruthy()
    expect(r.project.entities.find((e) => e.id === br.parentId)?.name).toBe('Saltmere Marshes')
    const ferry = r.project.chapters.find((c) => c.title === 'The Ferry')!
    expect(r.project.entities.find((e) => e.id === ferry.povId)?.name).toBe('Sefa Marrow')
    expect(r.project.boards.find((b) => b.name === 'Ideas')?.cards).toEqual([])
    expect(r.adopted.map((a) => a.path).toSorted()).toEqual([
      'boards/ideas.md',
      'chapters/01-09-ferry.md',
      'codex/characters/brannoc.md',
    ])
  })

  it('a partial read touches only the given files and never mutates frozen state', async () => {
    const p = sampleProject()
    useStore.setState({ project: p })
    useStore.getState().update((d) => void (d.title = d.title + '!'))
    const frozen = useStore.getState().project!
    expect(Object.isFrozen(frozen.chapters[0])).toBe(true)
    const all = texts(projectToFiles(frozen))
    const path = [...all.keys()].find((k) => k.includes('lanterns-at-dusk'))!
    const only = new Map([[path, all.get(path)!.replace('memories', 'MEMORIES')]])
    const { project: merged, touched } = await readStory(only, { base: frozen, partial: true })
    expect(merged.chapters).toHaveLength(frozen.chapters.length)
    expect(merged.chapters.find((c) => c.title === 'Lanterns at Dusk')!.body).toContain('MEMORIES')
    expect(merged.chapters.find((c) => c.title === 'Trial of Ash')!.body).toBe(
      frozen.chapters.find((c) => c.title === 'Trial of Ash')!.body,
    )
    expect(touched.chapters).toHaveLength(1)
    expect(touched.keys.size).toBe(0)
    expect(merged.boards).toBe(frozen.boards)
  })

  it('tolerates broken front matter', () => {
    expect(parseFrontmatter('no frontmatter here').body).toBe('no frontmatter here')
    expect(parseFrontmatter('---\n: : bad yaml [\n---\nbody').data).toEqual({})
  })

  it('gives every record a unique path even with duplicate names', () => {
    const q = blankProject('Dupes')
    q.entities.push(newEntity('character', 'Anna'), newEntity('character', 'Anna'), newEntity('character', 'Anna'))
    q.chapters.push(newChapter(q.volumes[0].id, 1, 'Chapter 1'))
    const paths = [...recordPaths(q).values()]
    expect(new Set(paths).size).toBe(paths.length)
  })
})

describe('exports', () => {
  it('numbers chapter titles without doubling placeholder names', () => {
    expect(numberedTitle(3, 'The Storm')).toBe('Chapter 3: The Storm')
    expect(numberedTitle(3, 'Chapter 3')).toBe('Chapter 3')
    expect(numberedTitle(4, '  ')).toBe('Chapter 4')
  })

  it('exports a clean manuscript and a story bible', () => {
    const p2 = sampleProject()
    p2.chapters[0].body += '\n\n> TODO: fix this\n\n%% secret note %%\n'
    const m = manuscript(p2)
    expect(m).toContain('# Volume One: Cinders')
    expect(m).toContain(`## Chapter 1: ${orderedChapters(p2)[0].title}`)
    expect(m).toContain(`## Chapter ${p2.chapters.length}: `)
    expect(m).not.toContain('TODO')
    expect(m).not.toContain('secret note')
    expect(m).not.toContain('[[')
    expect(stripNotes('See [[Sefa Marrow|her]] and [[Oduya Kest]].')).toBe('See her and Oduya Kest.')
    const bible = storyBible(p2)
    expect(bible).toContain('## Characters')
    expect(bible).toContain('NOT YET PAID OFF')
    expect(bible).toContain('Kindling')
    const ch = parseFrontmatter(chapterFile(p2, p2.chapters[0]))
    expect(ch.data.pov).toBe('Sefa Marrow')
  })
})
