import { beforeEach, describe, expect, it } from 'vitest'
import { sampleProject } from '../sample'
import type { Project } from '../types'
import { MemDir } from '../../test/memfs'
import { recordPaths } from './format/paths'
import { StoryFolder } from './sync'

describe('a chapter that changes outside while it is open', () => {
  let dir: MemDir
  let p: Project
  let folder: StoryFolder

  beforeEach(async () => {
    dir = new MemDir('story')
    p = sampleProject()
    folder = new StoryFolder(dir.handle)
    await folder.write(p, true)
  })

  /** Another program replaces `path`; Takuri notices and reads it. */
  async function changeOutside(path: string, text: string) {
    await dir.put(path, text)
    return folder.readChanged(await folder.changes(p), p)
  }

  it("keeps the writer's unsaved text when the same chapter changes outside, and snapshots the other version", async () => {
    const path = recordPaths(p).get(p.chapters[0].id)!
    const outside = (await dir.text(path))!.replace(/\n\n[\s\S]*$/, '\n\nWritten by an agent.\n')
    p = { ...p, chapters: p.chapters.map((c, i) => (i ? c : { ...c, body: c.body + ' Typed since the last save.' })) }
    const read = await changeOutside(path, outside)
    const c = read.project.chapters[0]
    expect(c.body).toContain('Typed since the last save.')
    expect(c.snapshots[0]).toMatchObject({ label: 'Changed outside Takuri', body: expect.stringContaining('agent') })
    expect(read.warnings.join()).toContain('unsaved edits')
  })

  it('takes an outside edit as it is when the writer has typed nothing since the last save', async () => {
    const path = recordPaths(p).get(p.chapters[0].id)!
    const outside = (await dir.text(path))!.replace(/\n\n[\s\S]*$/, '\n\nWritten by an agent.\n')
    const read = await changeOutside(path, outside)
    expect(read.project.chapters[0].body.trim()).toBe('Written by an agent.')
    expect(read.project.chapters[0].snapshots).toEqual(p.chapters[0].snapshots)
  })
})
