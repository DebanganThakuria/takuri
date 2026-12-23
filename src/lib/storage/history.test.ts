import { describe, expect, it } from 'vitest'
import { filesToProject, parseFrontmatter, projectToFiles, readStory, storyBible } from '../files'
import { sampleProject } from '../sample'
import type { HistoryRecord, Project } from '../types'
import { PLAIN_STORY } from '../../test/plainStory'
import { MemDir } from '../../test/memfs'
import { readFiles, StoryFolder } from './sync'
import { writeFile } from './fs'

const entry = (p: Project, name: string) => p.entities.find((e) => e.name === name)!

/** The sample story with a move, a hand-over and a lost item. */
function tracked() {
  const p = sampleProject()
  const [one, two] = p.chapters
  const id = (name: string) => entry(p, name).id
  entry(p, 'Sefa Marrow').history = [
    { id: 'hs_1', chapterId: one.id, placeId: id('Emberfall'), date: 318.5, note: 'On the roof' },
  ]
  const item = p.entities.find((e) => e.kind === 'item')!
  item.history = [
    { id: 'hs_2', chapterId: one.id, holderId: id('Sefa Marrow') },
    { id: 'hs_3', chapterId: two.id, lost: true, extra: { seen_by: 'nobody' } },
  ]
  return p
}

const pathOf = (p: Project, name: string) =>
  [...projectToFiles(p)].find(([path, text]) => path.startsWith('codex/') && String(text).includes(`name: ${name}`))![0]

/** The history of the entry as its file writes it. */
const written = (p: Project, name: string) =>
  parseFrontmatter(String(projectToFiles(p).get(pathOf(p, name)))).data.history

describe('history in front matter', () => {
  it('round-trips, naming chapters, places and holders', async () => {
    const p = tracked()
    expect(written(p, 'Sefa Marrow')).toEqual([
      { id: 'hs_1', chapter: p.chapters[0].title, place: 'Emberfall', date: 318.5, note: 'On the roof' },
    ])
    expect(await filesToProject(projectToFiles(p))).toEqual(p)
  })

  it('writes ids where a name would not say which record is meant, or nothing has it', async () => {
    const p = tracked()
    p.chapters[1].title = p.chapters[0].title
    entry(p, 'Sefa Marrow').history.push({ id: 'hs_4', chapterId: 'ch_gone', placeId: 'loc_gone' })
    expect(written(p, 'Sefa Marrow')).toMatchObject([
      { chapter: p.chapters[0].id },
      { chapter: 'ch_gone', place: 'loc_gone' },
    ])
    const back = await filesToProject(projectToFiles(p))
    expect(entry(back, 'Sefa Marrow').history).toEqual(entry(p, 'Sefa Marrow').history)
  })

  it('reads hand-edited values without losing any', async () => {
    const p = tracked()
    const path = pathOf(p, 'Sefa Marrow')
    const files = projectToFiles(p)
    files.set(
      path,
      String(files.get(path)).replace(
        /history:\n(?: .*\n)+/,
        [
          'history:',
          `  - chapter: ${p.chapters[1].title.toUpperCase()}`,
          '    place: emberfall',
          '    date: spring',
          '    lost: maybe',
          '    weather: rain',
          '  - just words',
          '  - chapter: [1, 2]',
          '    place: Nowhere Known',
          '',
        ].join('\n'),
      ),
    )
    const { project, warnings } = await readStory(files)
    const history = entry(project, 'Sefa Marrow').history
    expect(warnings).toEqual(['The history of Sefa Marrow item 1 is not an entry and was ignored'])
    expect(history).toEqual([
      {
        id: expect.stringMatching(/^hs_/),
        chapterId: p.chapters[1].id,
        placeId: entry(p, 'Emberfall').id,
        extra: { date: 'spring', lost: 'maybe', weather: 'rain' },
      },
      { id: expect.stringMatching(/^hs_/), placeId: 'Nowhere Known', extra: { chapter: [1, 2] } },
    ])
    expect(written(project, 'Sefa Marrow')).toMatchObject([
      { date: 'spring', lost: 'maybe', weather: 'rain', place: 'Emberfall' },
      { chapter: [1, 2], place: 'Nowhere Known' },
    ])
  })

  it('gives a repeated id a new one, and warns of a history that is not a list', async () => {
    const p = tracked()
    const files = projectToFiles(p)
    const path = pathOf(p, 'Sefa Marrow')
    files.set(path, String(files.get(path)).replace(/history:\n(?: .*\n)+/, 'history:\n  - id: a\n  - id: a\n'))
    const history: HistoryRecord[] = entry((await readStory(files)).project, 'Sefa Marrow').history
    expect(new Set(history.map((r) => r.id)).size).toBe(2)
    files.set(path, String(files.get(path)).replace(/history:\n(?: .*\n)+/, 'history: soon\n'))
    expect((await readStory(files)).warnings).toEqual(['The history of Sefa Marrow is not a list and was ignored'])
  })

  it('tells the story bible the latest of each', () => {
    const bible = storyBible(tracked())
    expect(bible).toContain('  - In Emberfall (from The Girl Who Forgot Her Mother)')
    expect(bible).toContain('  - Lost (from Lanterns at Dusk)')
  })
})

describe('a story with neither tracking nor suggestions', () => {
  it('is left byte for byte as it was by opening and saving', async () => {
    const dir = new MemDir('plain').handle
    for (const [path, text] of PLAIN_STORY) await writeFile(dir, path, text)
    const folder = new StoryFolder(dir)
    const { project } = await folder.read()
    const { written: count } = await folder.write(project)
    const { raw } = await readFiles(dir)
    for (const [path, text] of PLAIN_STORY) expect(raw.get(path), path).toBe(text)
    // Only the guide for agents, which these files leave out, is written.
    expect(count).toBe(1)
    expect([...raw.keys()].filter((path) => !PLAIN_STORY.some(([p]) => p === path))).toEqual(['AGENTS.md'])
  })
})
