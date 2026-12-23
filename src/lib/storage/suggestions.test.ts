import { describe, expect, it } from 'vitest'
import { chapterContext } from '../ai'
import { wordsOf } from '../cache'
import { manuscript, projectToFiles, projectToZip, readStory, storyBible, zipToFiles } from '../files'
import { sampleProject } from '../sample'
import type { Project, Suggestion } from '../types'
import { MemDir } from '../../test/memfs'
import { names, readTree, writeFile } from './fs'
import { applyRead } from './merge'
import { readFiles, StoryFolder } from './sync'
import { produce } from 'immer'

const AWKWARD = 'Line one\nline two\n---\n  indented: "quoted" # not a comment\ttab \u2028 end '

const suggestion = (id: string, rest: Partial<Suggestion> = {}): Suggestion => ({
  id,
  kind: 'fix',
  quote: 'ash',
  prefix: 'the ',
  suffix: ' came',
  text: 'Ash',
  reason: 'Zebra reason',
  at: Date.UTC(2026, 11, 20),
  ...rest,
})

/** The sample story with suggestions on its first chapter. */
function story(suggestions = [suggestion('sug_1'), suggestion('sug_2', { kind: 'note', text: 'Zebra note' })]) {
  const p = sampleProject()
  p.chapters[0].suggestions = suggestions
  return p
}

const fileOf = (p: Project) => `suggestions/${p.chapters[0].id}.md`

async function saved(p: Project) {
  const dir = new MemDir('s')
  const folder = new StoryFolder(dir.handle)
  await folder.write(p, true)
  const files = async () => [...(await readFiles(dir.handle)).raw.keys()]
  return { dir, folder, files }
}

describe('suggestion files', () => {
  it('keeps them apart from the chapter, and only while there are some', () => {
    const p = story()
    const files = projectToFiles(p)
    expect([...files.keys()].filter((k) => k.startsWith('suggestions/'))).toEqual([fileOf(p)])
    const chapterFiles = [...files].filter(([path]) => path.startsWith('chapters/'))
    expect(chapterFiles.join()).not.toContain('sug_1')
    expect([...projectToFiles(story([])).keys()].join()).not.toContain('suggestions/')
  })

  it('round-trips every kind, awkward text and unknown keys', async () => {
    const texts = ['', AWKWARD, ' leading', 'trailing ', '\r\nwindows\r\n', '- dash', 'null', '2026-12-20', '🔥é“”']
    const all = texts.map((t, i) =>
      suggestion(`sug_${i}`, { quote: t, prefix: t, suffix: t, text: t, reason: t, extra: { mood: 'grim' } }),
    )
    const kinds = (['rewrite', 'note', 'title', 'synopsis'] as const).map((kind) => suggestion(kind, { kind }))
    const p = story([...all, ...kinds])
    const { project, warnings } = await readStory(projectToFiles(p))
    expect(warnings).toEqual([])
    expect(project.chapters[0].suggestions).toEqual(p.chapters[0].suggestions)
    expect(project).toEqual(p)
  })

  it('drops an item it cannot understand with a warning, and gives a missing or repeated id', async () => {
    const p = story()
    const files = projectToFiles(p)
    files.set(
      fileOf(p),
      `---\nchapter: ${p.chapters[0].id}\nsuggestions:\n  - kind: fix\n    id: a\n  - kind: fix\n    id: a\n  - kind: poem\n  - words\n---\n`,
    )
    const { project, warnings } = await readStory(files)
    expect(new Set(project.chapters[0].suggestions.map((s) => s.id)).size).toBe(2)
    expect(warnings).toHaveLength(2)
  })

  it('leaves alone a file it cannot read, or one for no chapter or a covered one', async () => {
    const p = story()
    const { dir, folder, files } = await saved(p)
    await writeFile(dir.handle, fileOf(p), '---\nsuggestions: [\n---\n')
    await writeFile(dir.handle, 'suggestions/ch_gone.md', '---\nchapter: ch_gone\n---\n')
    await writeFile(dir.handle, 'suggestions/copy.md', `---\nchapter: ${p.chapters[1].id}\n---\n`)
    await writeFile(dir.handle, `suggestions/${p.chapters[1].id}.md`, `---\nchapter: ${p.chapters[1].id}\n---\n`)
    const read = await folder.read(p)
    expect(read.warnings.map((w) => w.split(',')[0]).toSorted()).toEqual(
      [fileOf(p), 'suggestions/ch_gone.md', 'suggestions/copy.md'].toSorted(),
    )
    await folder.write(read.project)
    expect(await files()).toEqual(expect.arrayContaining([fileOf(p), 'suggestions/ch_gone.md', 'suggestions/copy.md']))
    expect((await readFiles(dir.handle)).raw.get(fileOf(p))).toBe('---\nsuggestions: [\n---\n')
  })

  it('removes the file once all are resolved, and trashes it with its chapter', async () => {
    const p = story()
    const { dir, folder, files } = await saved(p)
    await folder.write(produce(p, (d) => void (d.chapters[0].suggestions = [])))
    expect((await files()).join()).not.toContain('suggestions/')
    await expect(dir.handle.getDirectoryHandle('.trash')).rejects.toThrow()
    await folder.write(p)
    expect(await files()).toContain(fileOf(p))
    await folder.write(produce(p, (d) => void d.chapters.shift()))
    const left = await files()
    expect(left).not.toContain(fileOf(p))
    const trash = await dir.handle.getDirectoryHandle('.trash')
    const stamps = await names(trash)
    const binned = await readTree(await trash.getDirectoryHandle([...stamps][0]))
    expect([...binned.keys()]).toContain(fileOf(p))
  })

  it('merges an outside edit without touching the chapter typed in meanwhile', async () => {
    const p = story()
    const { dir, folder } = await saved(p)
    const text = String((await readFiles(dir.handle)).raw.get(fileOf(p)))
    await writeFile(dir.handle, fileOf(p), text.replace('Zebra note', 'Edited outside'))
    const changed = await folder.changes(p)
    expect(changed).toEqual([fileOf(p)])
    const read = await folder.readChanged(changed, p)
    const typed = produce(p, (d) => void (d.chapters[0].body += ' More.'))
    const merged = produce(typed, (d) => applyRead(d, read))
    expect(merged.chapters[0].suggestions[1].text).toBe('Edited outside')
    expect(merged.chapters[0].body).toBe(typed.chapters[0].body)
  })

  it('leaves them out of counts, exports and anything copied for an AI', async () => {
    const p = story()
    const bare = produce(p, (d) => void (d.chapters[0].suggestions = []))
    expect(wordsOf(p.chapters[0])).toBe(wordsOf(bare.chapters[0]))
    const zipped = await zipToFiles(await projectToZip(p))
    const everything = [manuscript(p), storyBible(p), chapterContext(p, p.chapters[0].id), ...zipped.values()]
    expect(everything.join('\n')).not.toContain('Zebra')
    expect([...zipped.keys()].join()).not.toContain('suggestions/')
  })
})
