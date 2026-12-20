import { describe, expect, it } from 'vitest'
import { sampleProject } from '../sample'
import { MemDir } from '../../test/memfs'
import { StoryFolder } from './sync'
import { readStory } from './format/read'
import { projectToFiles } from './format/write'

const BROKEN = [
  '---',
  'id: map_varrow',
  'name: Varrow',
  'tileset: paperhex',
  'legend:',
  '\tsn: snow',
  'note: a: b: c',
  '---',
  '',
  '## Terrain',
  '',
  'sn sn',
  '',
].join('\n')

describe('a map file that cannot be read', () => {
  it('is left untouched on disk, kept out of the project, and warned about', async () => {
    const dir = new MemDir('story')
    const p = sampleProject()
    const first = new StoryFolder(dir.handle)
    await first.write(p, true)
    const maps = dir.paths().filter((x) => x.startsWith('maps/'))
    for (const m of maps) await dir.put(m, BROKEN)
    const folder = new StoryFolder(dir.handle)
    const read = await folder.read()
    expect(read.warnings.some((w) => w.includes('maps/'))).toBe(true)
    expect(read.project.maps).toEqual([])
    await folder.write(read.project)
    for (const m of maps) expect(await dir.text(m)).toBe(BROKEN)
    expect(dir.paths().filter((x) => x.startsWith('maps/'))).toEqual(maps)
  })

  it('is not read as an empty image map when the tileset line is missing but grids are present', async () => {
    const files = projectToFiles(sampleProject())
    const path = [...files.keys()].find((k) => k.startsWith('maps/'))!
    const text = (files.get(path) as string).replace(/^tileset: .*\n/m, '')
    files.set(path, text)
    const { project } = await readStory(files)
    const m = project.maps[0]
    expect(m.kind).toBe('tiles')
    expect(m.kind === 'tiles' && Object.keys(m.cells).length).toBeGreaterThan(0)
  })
})
