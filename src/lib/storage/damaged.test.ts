import { beforeEach, describe, expect, it } from 'vitest'
import { sampleProject } from '../sample'
import type { Project } from '../types'
import { MemDir } from '../../test/memfs'
import { parseFrontmatter, unreadableReason } from './format/common'
import { recordPaths } from './format/paths'
import { StoryFolder } from './sync'

describe('unreadableReason', () => {
  it('flags files that must not be read as records', () => {
    expect(unreadableReason('')).toMatch(/empty/)
    expect(unreadableReason('  \n')).toMatch(/empty/)
    expect(unreadableReason('---\nid: a\n---\nbody \uFFFD\uFFFD')).toMatch(/not text/)
    expect(unreadableReason('PK\0\0binary')).toMatch(/not text/)
    expect(unreadableReason('---\nid: ch_1\ntitle: The Gi')).toMatch(/cut off/)
    expect(unreadableReason('---\nbroken: [unclosed\nid: a\n---\nbody')).toMatch(/not valid YAML/)
  })

  it('accepts ordinary files, including ones with no front matter at all', () => {
    expect(unreadableReason('---\nid: a\n---\nbody')).toBeNull()
    expect(unreadableReason('---\nid: a\n---\n')).toBeNull()
    expect(unreadableReason('Just some words dropped into a folder.')).toBeNull()
  })
})

describe('a story folder with damaged files', () => {
  let dir: MemDir
  let p: Project
  let folder: StoryFolder
  const chapter = () => recordPaths(p).get(p.chapters[1].id)!

  beforeEach(async () => {
    dir = new MemDir('story')
    p = sampleProject()
    folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
  })

  /** Another program replaces `path`; Takuri notices and reads it. */
  async function damage(path: string, text: string) {
    await dir.put(path, text)
    const changed = await folder.changes(p)
    return folder.readChanged(changed, p)
  }

  it.each([
    ['broken YAML', '---\nbroken: [unclosed\nid: x\n---\nbody'],
    ['a cut off front matter', '---\nid: x\ntitle: The Gi'],
    ['binary bytes', 'PK\u0003\u0004\0\0\uFFFD\uFFFD'],
    ['nothing at all', ''],
  ])('leaves a chapter file with %s alone and saves the chapter under another name', async (_, text) => {
    const path = chapter()
    const read = await damage(path, text)
    expect(read.warnings.join()).toContain(path)
    expect(read.project.chapters).toHaveLength(p.chapters.length)
    const result = await folder.write(p)
    expect(result.blocked).toEqual([])
    expect(await dir.text(path)).toBe(text)
    const kept = dir.paths().find((x) => x.startsWith(path.replace('.md', '-')))
    expect(parseFrontmatter((await dir.text(kept!))!).data.id).toBe(p.chapters[1].id)
  })

  it('does not write over a damaged story.md, and says so', async () => {
    await damage('story.md', '---\ntitle: [oops\n---\n')
    const result = await folder.write(p)
    expect(result.blocked).toEqual(['story.md'])
    expect(await dir.text('story.md')).toBe('---\ntitle: [oops\n---\n')
  })

  it('leaves a second file with the same id alone', async () => {
    const copy = (await dir.text(chapter()))! + '\nA copy.\n'
    const read = await damage('chapters/01-09-copy.md', copy)
    expect(read.warnings.join()).toContain('same id')
    await folder.write(p)
    expect(await dir.text('chapters/01-09-copy.md')).toBe(copy)
  })

  it('leaves a chapter that was moved into the codex alone, and does not make an entry of it', async () => {
    const moved = (await dir.text(chapter()))!
    await (await dir.getDirectoryHandle('chapters')).removeEntry(chapter().replace('chapters/', ''))
    const read = await damage('codex/characters/lanterns.md', moved)
    expect(read.warnings.join()).toContain('wrong folder')
    expect(read.project.entities).toHaveLength(p.entities.length)
    await folder.write(p)
    expect(await dir.text('codex/characters/lanterns.md')).toBe(moved)
  })
})
