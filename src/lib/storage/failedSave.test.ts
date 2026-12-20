import { describe, expect, it } from 'vitest'
import { sampleProject } from '../sample'
import { MemDir } from '../../test/memfs'
import { recordPaths } from './format/paths'
import { writeFile } from './fs'
import { library, resetLibrary } from './state'
import { saveStory } from './stories'

describe('a save that fails', () => {
  it('keeps what Takuri knows about the files, so the retry writes the change', async () => {
    const root = new MemDir('library')
    const p = sampleProject()
    resetLibrary(root.handle)
    library.folders.set(p.id, 'the-ashen-crown')
    await saveStory(p)
    const path = `the-ashen-crown/${recordPaths(p).get(p.chapters[0].id)}`
    const edited = { ...p, chapters: p.chapters.map((c, i) => (i ? c : { ...c, body: c.body + ' Typed once.' })) }

    const file = (await root.at(path)) as unknown as { createWritable: () => Promise<unknown> }
    const original = file.createWritable.bind(file)
    file.createWritable = async () => {
      throw new DOMException('disk full', 'QuotaExceededError')
    }
    await expect(saveStory(edited)).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(library.states.has('the-ashen-crown')).toBe(true)

    file.createWritable = original as never
    await saveStory(edited)
    expect(await root.text(path)).toContain('Typed once.')
  })

  it('aborts the half-written copy when a write throws', async () => {
    let aborted = false
    const dir = {
      getFileHandle: async () => ({
        createWritable: async () => ({
          write: async () => {
            throw new DOMException('disk full', 'QuotaExceededError')
          },
          close: async () => undefined,
          abort: async () => void (aborted = true),
        }),
      }),
    } as unknown as FileSystemDirectoryHandle
    await expect(writeFile(dir, 'a.md', 'text')).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(aborted).toBe(true)
  })
})
