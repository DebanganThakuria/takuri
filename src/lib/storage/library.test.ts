import { beforeEach, describe, expect, it } from 'vitest'
import { clear as idbClear, set as idbSet } from 'idb-keyval'
import { sampleProject } from '../sample'
import { blankProject } from '../actions'
import { GENERATED_NOTE, parseFrontmatter, projectToFiles } from '../files'
import { useStore } from '../store'
import { legacyFiles } from '../../test/legacy'
import { MemDir } from '../../test/memfs'
import { moveToTrash, trashName, uniqueSlug, unusedName } from './library'
import { StoryFolder } from './sync'
import { refreshLibrary, startLibrary } from './session'
import { library, resetLibrary } from './state'

/** Writes a whole file map into a folder, as another program would. */
async function putAll(dir: MemDir, files: Map<string, string | Blob>) {
  for (const [path, data] of files) await dir.put(path, data)
}

describe('library folder names', () => {
  it('de-duplicates story folder names, ignoring case', () => {
    expect(uniqueSlug('The Ashen Crown', new Set())).toBe('the-ashen-crown')
    expect(uniqueSlug('The Ashen Crown', new Set(['the-ashen-crown', 'The-Ashen-Crown-2']))).toBe('the-ashen-crown-3')
    expect(uniqueSlug('???', new Set(['untitled']))).toBe('untitled-2')
    expect(unusedName('a-2026-12-13-0905', new Set(['a-2026-12-13-0905']))).toBe('a-2026-12-13-0905-2')
  })

  it('names trash folders after the story and the local time', () => {
    expect(trashName('the-ashen-crown', new Date(2026, 11, 13, 9, 5))).toBe('the-ashen-crown-2026-12-13-0905')
    expect(trashName('x', new Date(2027, 0, 2, 23, 59))).toBe('x-2027-01-02-2359')
  })

  it('moves a story folder into .trash, copying before removing', async () => {
    const root = new MemDir()
    await root.put('the-ashen-crown/story.md', '---\nid: a\n---\n')
    await root.put('the-ashen-crown/chapters/01-01-one.md', 'one')
    const at = new Date(2026, 11, 13, 9, 5)
    expect(await moveToTrash(root.handle, 'the-ashen-crown', at)).toBe('.trash/the-ashen-crown-2026-12-13-0905')
    await root.put('the-ashen-crown/story.md', '---\nid: b\n---\n')
    expect(await moveToTrash(root.handle, 'the-ashen-crown', at)).toBe('.trash/the-ashen-crown-2026-12-13-0905-2')
    expect(root.at('the-ashen-crown')).toBeUndefined()
    expect(await root.text('.trash/the-ashen-crown-2026-12-13-0905/chapters/01-01-one.md')).toBe('one')
  })
})

describe('a story folder', () => {
  let dir: MemDir
  beforeEach(() => {
    dir = new MemDir('story')
  })

  it('writes the new layout and reads it back unchanged', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    expect(dir.paths()).toEqual([...projectToFiles(p).keys()].toSorted())
    const back = await new StoryFolder(dir.handle).read()
    expect(back.project).toEqual(p)
  })

  it('migrates a takuri.json folder on the next save, removing the index last', async () => {
    const p = sampleProject()
    await putAll(dir, legacyFiles(p))
    const folder = new StoryFolder(dir.handle)
    const r = await folder.read()
    expect(r.legacy).toBe(true)
    const result = await folder.write(r.project)
    expect(result.conflicts).toEqual([])
    expect(dir.at('takuri.json')).toBeUndefined()
    expect(parseFrontmatter((await dir.text('story.md'))!).data.format).toBe('takuri/2')
    expect(dir.paths().filter((x) => x.startsWith('boards/'))).toHaveLength(p.boards.length)
    const again = await new StoryFolder(dir.handle).read()
    expect(again.legacy).toBe(false)
    expect(again.project.chapters.map((c) => c.id).toSorted()).toEqual(p.chapters.map((c) => c.id).toSorted())
  })

  it('gives files without ids an id and moves them to their own name', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    await dir.put('codex/characters/new person.md', '---\nname: Brannoc\n---\n\nA ferryman.\n')
    const fresh = new StoryFolder(dir.handle)
    const read = await fresh.read()
    expect(read.adopted).toHaveLength(1)
    await fresh.write(read.project)
    expect(dir.at('codex/characters/new person.md')).toBeUndefined()
    const text = (await dir.text('codex/characters/brannoc.md'))!
    expect(parseFrontmatter(text).data.id).toBe(read.adopted[0].id)
  })

  it('never overwrites or deletes a file changed outside since it was read', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    const paths = projectToFiles(p)
    const [chapterPath] = [...paths.keys()].filter((k) => k.startsWith('chapters/'))
    await dir.put(chapterPath, (paths.get(chapterPath) as string).replace('ash', 'ASH'))
    const edited = { ...p, chapters: p.chapters.map((c) => ({ ...c, body: c.body + '\nMore.' })) }
    const r = await folder.write(edited)
    expect(r.conflicts).toEqual([chapterPath])
    expect(await dir.text(chapterPath)).toContain('ASH')
    // Deleting that chapter in Takuri leaves the changed file alone too.
    const gone = (await new StoryFolder(dir.handle).read()).project
    const id = parseFrontmatter((await dir.text(chapterPath))!).data.id
    await dir.put(chapterPath, (await dir.text(chapterPath))! + '\nEven more.')
    await folder.write({ ...gone, chapters: gone.chapters.filter((c) => c.id !== id) })
    expect(dir.at(chapterPath)).toBeDefined()
  })

  it('moves the file of a deleted record into the story .trash, byte for byte, and not one that was renamed', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    const files = projectToFiles(p)
    const target = [...files.keys()].find(
      (k) => k.startsWith('chapters/') && (files.get(k) as string).includes(`id: ${p.chapters[0].id}`),
    )!
    const before = await dir.text(target)
    const renamed = { ...p.chapters[1], title: 'A New Title' }
    const next = { ...p, chapters: [renamed, ...p.chapters.slice(2)] }
    await folder.write(next)
    expect(dir.at(target)).toBeUndefined()
    const trashed = dir.paths().filter((x) => x.startsWith('.trash/'))
    expect(trashed).toHaveLength(1)
    expect(trashed[0]).toMatch(new RegExp(`^\\.trash/\\d{4}-\\d\\d-\\d\\d-\\d{4}/${target}$`))
    expect(await dir.text(trashed[0])).toBe(before)
  })

  it('finds outside changes and merges only those records', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    const files = projectToFiles(p)
    const path = [...files.keys()].find((k) => k.startsWith('chapters/'))!
    await dir.put(path, (files.get(path) as string) + '\nAdded by an agent.')
    await dir.put('AGENTS.md', 'scribbles')
    const changed = await folder.changes(p)
    expect(changed).toEqual([path])
    const r = await folder.readChanged(changed, p)
    expect(r.touched.chapters).toHaveLength(1)
    expect(r.project.chapters.find((c) => c.id === r.touched.chapters[0])!.body).toContain('Added by an agent.')
    expect(await folder.changes(p)).toEqual([])
  })

  it('rewrites generated files on save', async () => {
    const p = sampleProject()
    const folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
    await dir.put('AGENTS.md', 'scribbles')
    await dir.put('STORY-BIBLE.md', 'scribbles')
    await folder.write({ ...p, title: 'Renamed' })
    expect((await dir.text('AGENTS.md'))!.split('\n')[0]).toBe(GENERATED_NOTE)
    expect(await dir.text('STORY-BIBLE.md')).toContain('# Renamed')
  })
})

describe('the library', () => {
  let root: MemDir
  beforeEach(async () => {
    await idbClear()
    root = new MemDir('Takuri')
    resetLibrary(root.handle as never)
    useStore.setState({ project: null, projects: [], storage: 'ready', saveState: 'saved', saveProblem: null })
  })

  it('needs a supported browser', async () => {
    await startLibrary()
    expect(useStore.getState().storage).toBe('unsupported')
  })

  it('lists story folders and writes browser-only stories into their own folders once', async () => {
    const onDisk = sampleProject()
    await putAll(root, new Map([...projectToFiles(onDisk)].map(([k, v]) => [`the-ashen-crown/${k}`, v])))
    const browserOnly = blankProject('The Ashen Crown')
    await idbSet(`takuri:project:${browserOnly.id}`, browserOnly)
    await idbSet('takuri:index', [
      { id: browserOnly.id, title: browserOnly.title, subtitle: '', updatedAt: 1, words: 0, chapters: 1 },
    ])
    await refreshLibrary()
    const shelf = useStore.getState().projects
    expect(shelf.map((m) => m.folder).toSorted()).toEqual(['the-ashen-crown', 'the-ashen-crown-2'])
    expect(parseFrontmatter((await root.text('the-ashen-crown-2/story.md'))!).data.id).toBe(browserOnly.id)
    expect(useStore.getState().toasts.some((t) => t.text.startsWith('Moved 1 story'))).toBe(true)
    await refreshLibrary()
    expect(root.paths().filter((x) => x.endsWith('story.md'))).toHaveLength(2)
    expect(library.folders.get(onDisk.id)).toBe('the-ashen-crown')
  })

  it('creates, saves and trashes a story through the store', async () => {
    const st = useStore.getState()
    const p = blankProject('Saved Story')
    await st.addProject(p)
    expect(parseFrontmatter((await root.text('saved-story/story.md'))!).data.title).toBe('Saved Story')
    await useStore.getState().openProject(p.id)
    useStore.getState().update((d) => void (d.synopsis = 'Saved synopsis'))
    await useStore.getState().flush()
    expect(useStore.getState().saveState).toBe('saved')
    expect(parseFrontmatter((await root.text('saved-story/story.md'))!).body).toBe('Saved synopsis')
    useStore.getState().update((d) => void (d.title = 'dirty'))
    await useStore.getState().deleteProject(p.id)
    await new Promise((r) => setTimeout(r, 900))
    await useStore.getState().flush()
    expect(root.at('saved-story')).toBeUndefined()
    expect(root.paths().some((x) => x.startsWith('.trash/saved-story-') && x.endsWith('/story.md'))).toBe(true)
    expect(useStore.getState().projects.some((x) => x.id === p.id)).toBe(false)
    expect(useStore.getState().project).toBe(null)
  })

  it('keeps changes in the cache and reports a save that fails', async () => {
    const p = blankProject('Lost Folder')
    await useStore.getState().addProject(p)
    await useStore.getState().openProject(p.id)
    resetLibrary(null)
    useStore.getState().update((d) => void (d.synopsis = 'Kept'))
    await useStore.getState().flush()
    expect(useStore.getState().saveState).toBe('error')
    expect(useStore.getState().saveProblem?.fix).toBe('reconnect')
    useStore.setState({ saveState: 'saved', saveProblem: null })
    useStore.getState().closeProject()
  })
})
