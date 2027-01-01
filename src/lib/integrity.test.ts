import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { change, entry, openSample, project } from '../test/assistant'
import { MemDir } from '../test/memfs'
import { appendChapter, appendVolume, moveChapter, orderedChapters, removeChapter, removeEntity } from './actions'
import { adoptStrays, newEntity } from './model'
import { sampleProject } from './sample'
import type { Project } from './types'
import { chapterFile, projectToFiles } from './files'
import { writeFile } from './storage/fs'
import { recordPaths } from './storage/format/paths'
import { StoryFolder } from './storage/sync'

/** What keeps a story in memory the same as the one its files give back. */

async function reread(p: ReturnType<typeof sampleProject>) {
  const folder = new StoryFolder(new MemDir('s').handle)
  await folder.write(p, true)
  return (await folder.read()).project
}

describe('a story read back from its files', () => {
  it('keeps each chapter in its volume when two volumes share a title', async () => {
    let second = ''
    let chapter = ''
    const p = produce(sampleProject(), (d) => {
      second = appendVolume(d, d.volumes[0].title).id
      chapter = appendChapter(d, second, 'Echo').id
    })
    expect((await reread(p)).chapters.find((c) => c.id === chapter)!.volumeId).toBe(second)
  })
})

describe('a chapter added after a deletion', () => {
  it('has a place of its own', () => {
    const p = produce(sampleProject(), (d) => {
      removeChapter(d, d.chapters[0].id)
      appendChapter(d, d.chapters[0].volumeId)
    })
    const places = p.chapters.map((c) => `${c.volumeId} ${c.order}`)
    expect(new Set(places).size).toBe(places.length)
  })
})

/** Two volumes: A, B, C in the first and D in the second. */
const twoVolumes = () => {
  const ids: Record<string, string> = {}
  const p = produce(sampleProject(), (d) => {
    d.chapters = []
    d.volumes = []
    ids.one = appendVolume(d, 'One').id
    ids.two = appendVolume(d, 'Two').id
    for (const t of ['A', 'B', 'C']) ids[t] = appendChapter(d, ids.one, t).id
    ids.D = appendChapter(d, ids.two, 'D').id
  })
  return { p, ids }
}

const layout = (p: Project) => orderedChapters(p).map((c) => `${c.title}${c.order}`)

describe('moving a chapter', () => {
  it('puts it before or after another one', () => {
    const { p, ids } = twoVolumes()
    expect(layout(produce(p, (d) => moveChapter(d, ids.C, { chapterId: ids.A, side: 'before' })))).toEqual([
      'C0',
      'A1',
      'B2',
      'D0',
    ])
    expect(layout(produce(p, (d) => moveChapter(d, ids.A, { chapterId: ids.B, side: 'after' })))).toEqual([
      'B0',
      'A1',
      'C2',
      'D0',
    ])
  })

  it('renumbers both volumes when it changes volume', () => {
    const { p, ids } = twoVolumes()
    expect(layout(produce(p, (d) => moveChapter(d, ids.A, { volumeId: ids.two })))).toEqual(['B0', 'C1', 'D0', 'A1'])
  })

  it('leaves the story alone when dropped on itself or when its spot is gone', () => {
    const { p, ids } = twoVolumes()
    expect(produce(p, (d) => moveChapter(d, ids.A, { chapterId: ids.A, side: 'after' }))).toBe(p)
    expect(produce(p, (d) => moveChapter(d, ids.A, { chapterId: 'gone', side: 'after' }))).toBe(p)
  })
})

describe('removing an entry', () => {
  it('takes it out of factions too', () => {
    const sample = sampleProject()
    const faction = sample.entities.find((e) => e.memberIds?.length)!
    const member = faction.memberIds![0]
    const after = produce(sample, (d) => removeEntity(d, member))
    expect(after.entities.find((e) => e.id === faction.id)!.memberIds).not.toContain(member)
  })
})

describe('a thread that lost a card', () => {
  it('is dropped', () => {
    const p = produce(sampleProject(), (d) => {
      d.boards[0].threads.push({ id: 'th_x', from: 'gone', to: d.boards[0].cards[0].id } as never)
    })
    expect(adoptStrays(p).boards[0].threads.map((t) => t.id)).not.toContain('th_x')
  })
})

describe('a list an agent sends with a repeat', () => {
  it('is kept once', async () => {
    openSample()
    const { id } = entry('Sefa Marrow')
    const faction = project().entities.find((e) => e.kind === 'faction')!
    const lists = { aliases: ['Sef', 'Sef'], tags: ['a', 'a'], memberIds: [id, id] }
    await change('save_entry', { entryId: faction.id, ...lists })
    expect(project().entities.find((e) => e.id === faction.id)).toMatchObject({
      aliases: ['Sef'],
      tags: ['a'],
      memberIds: [id],
    })
    const { eventId } = await change<{ eventId: string }>('save_event', {
      title: 'Twice',
      start: 1,
      laneId: project().lanes[0].id,
      entryIds: [id, id],
    })
    expect(project().events.find((e) => e.id === eventId)!.entityIds).toEqual([id])
  })
})

/**
 * Links written by name, in a story where the name alone would read back as another record: two characters,
 * two locations, a character and a location sharing an alias, and twins among chapters, tiers, power systems
 * and volumes. Every link points at the second of the pair.
 */
function twins() {
  let ids!: Record<'john' | 'keep' | 'namesake' | 'holder' | 'chapter' | 'volume' | 'system', string>
  const p = produce(sampleProject(), (d) => {
    const add = (kind: 'character' | 'location' | 'faction' | 'item', name: string) => {
      const e = newEntity(kind, name)
      d.entities.push(e)
      return d.entities[d.entities.length - 1]
    }
    add('character', 'John')
    const john = add('character', 'John')
    add('location', 'Keep')
    const keep = add('location', 'Keep')
    // An entry whose name is another's alias: Sefa is listed first, and also answers to "Wren".
    d.entities[0].aliases.push('Wren')
    const namesake = add('character', 'Wren')

    const sys = d.powerSystems[0]
    const copy = structuredClone(sampleProject().powerSystems[0])
    d.powerSystems.push({ ...copy, id: 'ps_twin', name: sys.name })
    const system = d.powerSystems[1]
    system.tiers.forEach((t, i) => (t.id = `twin_${i}`))
    system.tiers[1].name = system.tiers[0].name

    const volume = appendVolume(d, d.volumes[0].title)
    appendChapter(d, volume.id, 'Echo')
    const chapter = appendChapter(d, volume.id, 'Echo')
    chapter.povId = john.id

    const faction = add('faction', 'Order')
    faction.memberIds = [john.id, namesake.id]
    const scout = add('character', 'Scout')
    scout.parentId = keep.id
    scout.powerSystemId = system.id
    scout.progression = [{ id: 'pr_twin', chapterId: chapter.id, tier: 1, stats: {} }]
    scout.history = [{ id: 'hs_place', chapterId: chapter.id, placeId: keep.id }]
    const lamp = add('item', 'Lamp')
    lamp.history = [{ id: 'hs_holder', chapterId: chapter.id, holderId: john.id }]
    ids = {
      john: john.id,
      keep: keep.id,
      namesake: namesake.id,
      holder: faction.id,
      chapter: chapter.id,
      volume: volume.id,
      system: system.id,
    }
  })
  return { p, ids }
}

/** Every link of a story that its files write by name. */
const links = (p: Project) => ({
  chapters: p.chapters.map((c) => [c.id, c.volumeId, c.povId]),
  entries: p.entities.map((e) => ({
    id: e.id,
    parent: e.parentId,
    members: e.memberIds,
    system: e.powerSystemId,
    progression: e.progression.map((s) => [s.chapterId, s.tier]),
    history: e.history.map((h) => [h.chapterId, h.placeId, h.holderId]),
  })),
})

describe('links between records that share a name', () => {
  it('read back as the same records', async () => {
    const { p, ids } = twins()
    const read = await reread(p)
    expect(read.chapters.find((c) => c.id === ids.chapter)).toMatchObject({ povId: ids.john, volumeId: ids.volume })
    expect(links(read)).toEqual(links(p))
  })

  it('keep the name as written and add the id only where it is needed', () => {
    const { p, ids } = twins()
    const chapter = chapterFile(
      p,
      p.chapters.find((c) => c.id === ids.chapter)!,
    )
    expect(chapter).toContain('pov: John')
    expect(chapter).toContain(`pov_id: ${ids.john}`)
    const sample = sampleProject()
    for (const [path, data] of projectToFiles(sample))
      if (/^(chapters|codex)\//.test(path)) expect(data).not.toMatch(/_ids?:/)
  })

  it('follow a name changed by hand, and keep to the id while it still answers', async () => {
    const { p, ids } = twins()
    const folder = new MemDir('s')
    await new StoryFolder(folder.handle).write(p, true)
    const path = recordPaths(p).get(ids.chapter)!
    const text = chapterFile(
      p,
      p.chapters.find((c) => c.id === ids.chapter)!,
    )
    await writeFile(folder.handle, path, text.replace('pov: John', 'pov: Scout'))
    const read = (await new StoryFolder(folder.handle).read()).project
    const scout = read.entities.find((e) => e.name === 'Scout')!
    expect(read.chapters.find((c) => c.id === ids.chapter)!.povId).toBe(scout.id)
  })
})
