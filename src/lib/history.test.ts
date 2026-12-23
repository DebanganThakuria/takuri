import { beforeEach, describe, expect, it } from 'vitest'
import { addEntity, blankProject, deleteEntity, flushWordLog, newEvent, setChapterBody } from './actions'
import { newEntity, newVolume } from './model'
import { resetLibrary } from './storage/state'
import { useStore } from './store'
import type { Project } from './types'
import { MemDir } from '../test/memfs'

const S = () => useStore.getState()
const project = () => S().project!
const open = (p: Project) =>
  useStore.setState({ project: p, past: [], future: [], activity: [], lastTag: null, toasts: [], saveState: 'saved' })

beforeEach(() => {
  resetLibrary(new MemDir('Takuri').handle as never)
  open(blankProject('Test'))
})

/** A change by the assistant; returns its entry's id. */
const assistant = (fn: Recipe, summary = 'Changed') => S().applyAssistant(fn, summary)!.id

describe('the writer’s undo around the assistant', () => {
  it('keeps a change the assistant made after the step being undone', () => {
    S().update((d) => void (d.title = 'Mine'))
    assistant((d) => void (d.entities = [newEntity('lore', 'Theirs')]))
    S().undo()
    expect(project().title).toBe('Test')
    expect(project().entities.map((e) => e.name)).toEqual(['Theirs'])
    S().redo()
    expect(project().title).toBe('Mine')
    expect(project().entities).toHaveLength(1)
  })

  it('does not record the assistant’s change as a step, and keeps redo', () => {
    S().update((d) => void (d.title = 'Mine'))
    S().undo()
    assistant((d) => void (d.synopsis = 'Theirs'))
    expect(S().past).toHaveLength(0)
    S().redo()
    expect(project()).toMatchObject({ title: 'Mine', synopsis: 'Theirs' })
  })

  it('keeps typing coalesced across an assistant change', () => {
    S().update((d) => void (d.title = 'M'), 'title')
    assistant((d) => void (d.synopsis = 'Theirs'))
    S().update((d) => void (d.title = 'Mine'), 'title')
    expect(S().past).toHaveLength(1)
    S().undo()
    expect(project()).toMatchObject({ title: 'Test', synopsis: 'Theirs' })
  })

  it('starts a new step when the assistant changed the very thing being typed', () => {
    S().update((d) => void (d.title = 'M'), 'title')
    assistant((d) => void (d.title = 'Theirs'))
    S().update((d) => void (d.title = 'Theirs, mine'), 'title')
    expect(S().past).toHaveLength(2)
    S().undo()
    expect(project().title).toBe('Theirs')
    // The step before can no longer change the title, so nothing is left to undo.
    S().undo()
    expect(project().title).toBe('Theirs')
    expect(S().past).toEqual([])
  })

  it('passes over a step that no longer changes anything, to the next one that does', () => {
    S().update((d) => void (d.synopsis = 'Mine'))
    S().update((d) => void (d.title = 'Mine'))
    assistant((d) => void (d.title = 'Theirs'))
    S().undo()
    expect(project()).toMatchObject({ title: 'Theirs', synopsis: '' })
    expect(S().past).toEqual([])
    expect(S().future).toHaveLength(1)
    S().redo()
    expect(project().synopsis).toBe('Mine')
  })

  it('passes over a step to redo that no longer changes anything', () => {
    S().update((d) => void (d.title = 'Mine'))
    S().update((d) => void (d.synopsis = 'Mine'))
    S().undo()
    S().undo()
    assistant((d) => void (d.title = 'Theirs'))
    S().redo()
    expect(project()).toMatchObject({ title: 'Theirs', synopsis: 'Mine' })
    expect(S().future).toEqual([])
    S().redo()
    expect(S().past).toHaveLength(1)
  })

  it('takes the word log back with the typing, even after an assistant change', () => {
    const id = project().chapters[0].id
    setChapterBody(id, 'one two three')
    assistant((d) => void (d.synopsis = 'Theirs'))
    flushWordLog()
    expect(Object.values(project().writingLog)).toEqual([3])
    S().undo()
    expect(project().writingLog).toEqual({})
    expect(project().chapters[0].body).toBe('')
    expect(project().synopsis).toBe('Theirs')
  })

  it('leaves a record the writer added once the assistant has worked on it', () => {
    const e = addEntity('character', 'Ada')
    assistant((d) => void (d.entities[0].summary = 'Theirs'))
    S().undo()
    expect(project().entities[0]).toMatchObject({ id: e.id, summary: 'Theirs' })
  })

  it('keeps a lane the assistant has since put an event in', () => {
    S().update((d) => void d.lanes.push({ id: 'lane_new', name: 'New', color: '#000000' }))
    assistant((d) => void d.events.push(newEvent('lane_new', 1)))
    S().undo()
    expect(project().lanes.map((l) => l.id)).toContain('lane_new')
  })

  it('undoes only the writer’s deletion from its toast', () => {
    const e = addEntity('character', 'Ada')
    deleteEntity(e.id)
    assistant((d) => void (d.synopsis = 'Theirs'))
    S()
      .toasts.find((t) => t.action?.label === 'Undo')!
      .action!.run()
    expect(project()).toMatchObject({ synopsis: 'Theirs', entities: [{ name: 'Ada' }] })
  })
})

describe('assistant changes', () => {
  it('shows one assistant toast, that of the latest change', () => {
    S().toast('Saved to disk')
    assistant((d) => void (d.title = 'One'), 'Renamed')
    assistant((d) => void (d.synopsis = 'Two'), 'Summed up')
    expect(S().toasts.map((t) => t.text)).toEqual(['Saved to disk', 'Summed up'])
  })

  it('records an entry, newest first, with a toast that reverts it', () => {
    assistant((d) => void (d.synopsis = 'Two'), 'Summed up')
    assistant((d) => void (d.title = 'One'), 'Renamed')
    expect(S().activity.map((a) => [a.summary, a.reverted])).toEqual([
      ['Renamed', false],
      ['Summed up', false],
    ])
    expect(S().saveState).toBe('dirty')
    S()
      .toasts.find((t) => t.text === 'Renamed')!
      .action!.run()
    expect(project()).toMatchObject({ title: 'Test', synopsis: 'Two' })
    expect(S().activity[0].reverted).toBe(true)
  })

  it('records nothing for a change that changes nothing', () => {
    expect(S().applyAssistant(() => {}, 'Nothing')).toBeNull()
    expect(S().applyAssistant((d) => void (d.updatedAt += 5), 'Touched')).toBeNull()
    expect(S().applyAssistant((d) => void (d.title = 'Test'), 'Same')).toBeNull()
    expect(S().activity).toEqual([])
    expect(S().saveState).toBe('saved')
  })

  it('reports conflicts and changes nothing until forced', () => {
    const id = assistant((d) => {
      d.title = 'Theirs'
      d.synopsis = 'Theirs'
    })
    S().update((d) => void (d.title = 'Mine'))
    const before = project()
    expect(S().revertAssistant(id)).toEqual({ ok: false, conflicts: [{ path: ['title'], reason: 'changed' }] })
    expect(project()).toBe(before)
    expect(S().revertAssistant(id, { force: true })).toEqual({ ok: true, conflicts: [] })
    expect(project()).toMatchObject({ title: 'Test', synopsis: '' })
  })

  it('asks from the toast before overwriting, and says what a forced revert kept', () => {
    assistant((d) => void d.volumes.push({ ...newVolume('New', 1), id: 'v_new' }), 'Added a volume')
    S().update((d) => void (d.chapters[0].volumeId = 'v_new'))
    S()
      .toasts.find((t) => t.text === 'Added a volume')!
      .action!.run()
    const ask = S().toasts.at(-1)!
    expect(ask.action?.label).toBe('Revert anyway')
    expect(project().volumes).toHaveLength(2)
    ask.action!.run()
    expect(S().toasts.at(-1)!.text).toContain('is kept')
    expect(project().volumes).toHaveLength(2)
    expect(S().activity[0].reverted).toBe(true)
  })

  it('ignores an unknown or already reverted entry', () => {
    const id = assistant((d) => void (d.title = 'Theirs'))
    S().revertAssistant(id)
    expect(S().revertAssistant(id)).toEqual({ ok: false, conflicts: [] })
    expect(S().revertAssistant('nope')).toEqual({ ok: false, conflicts: [] })
  })

  it('keeps the last 200', () => {
    for (let i = 0; i < 205; i++) assistant((d) => void (d.title = `T${i}`), `#${i}`)
    expect(S().activity).toHaveLength(200)
    expect(S().activity[0].summary).toBe('#204')
  })

  it('is forgotten when the story is closed', async () => {
    const p = project()
    await S().addProject(p)
    assistant((d) => void (d.title = 'Theirs'))
    await S().openProject(p.id)
    expect(S().activity).toEqual([])
    assistant((d) => void (d.title = 'Again'))
    S().closeProject()
    expect(S().activity).toEqual([])
  })

  it('does nothing without an open story', () => {
    useStore.setState({ project: null })
    expect(S().applyAssistant((d) => void (d.title = 'x'), 'x')).toBeNull()
  })
})

const laneIds = () => project().lanes.map((l) => l.id)
const eventsOnLanes = () => project().events.every((e) => laneIds().includes(e.laneId))
const chaptersInVolumes = () => project().chapters.every((c) => project().volumes.some((v) => v.id === c.volumeId))

describe('after undo, redo or revert, nothing is left invisible', () => {
  it('moves an event brought back by undo to a lane that exists', () => {
    const [main] = laneIds()
    S().update((d) => void d.lanes.push({ id: 'lane_side', name: 'Side', color: '#000000' }))
    S().update((d) => void d.events.push(newEvent('lane_side', 1)))
    S().update((d) => void (d.events = []))
    assistant((d) => void (d.lanes = d.lanes.filter((l) => l.id !== 'lane_side')))
    S().undo()
    expect(project().events.map((e) => e.laneId)).toEqual([main])
  })

  it('makes a lane for an event brought back by redo when none is left', () => {
    S().update((d) => void d.events.push(newEvent(d.lanes[0].id, 1)))
    S().undo()
    assistant((d) => void (d.lanes = []))
    S().redo()
    expect(project().lanes).toHaveLength(1)
    expect(eventsOnLanes()).toBe(true)
  })

  it('moves a chapter brought back by a revert to the end of a volume that exists', () => {
    const chapterId = project().chapters[0].id
    S().update((d) => {
      d.volumes.push({ ...newVolume('Two', 1), id: 'vol_two' })
      d.chapters.push({ ...d.chapters[0], id: 'ch_two', volumeId: 'vol_two' })
    })
    const id = assistant((d) => void (d.chapters = d.chapters.filter((c) => c.id !== 'ch_two')))
    S().update((d) => void (d.volumes = d.volumes.filter((v) => v.id !== 'vol_two')))
    S().revertAssistant(id)
    expect(project().chapters.map((c) => c.id)).toEqual([chapterId, 'ch_two'])
    expect(project().chapters[1].order).toBe(1)
    expect(chaptersInVolumes()).toBe(true)
  })

  it('makes a volume for a chapter when none is left', () => {
    const chapterId = project().chapters[0].id
    const id = assistant((d) => void (d.chapters = []))
    S().update((d) => void (d.volumes = []))
    S().revertAssistant(id)
    expect(project().chapters.map((c) => c.id)).toEqual([chapterId])
    expect(chaptersInVolumes()).toBe(true)
  })
})

/** A small seeded random source (mulberry32), so a failing run replays from its seed. */
function random(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { int: (n: number) => Math.floor(next() * n) }
}

type Recipe = Parameters<ReturnType<typeof S>['applyAssistant']>[0]

/** A story as data, without the times that say when records were touched. */
const content = (p: Project) =>
  JSON.parse(JSON.stringify(p, (k, v: unknown) => (k === 'updatedAt' ? undefined : v))) as Project

/** The story with its entries in id order. */
const byId = (p: Project) => ({ ...p, entities: p.entities.toSorted((a, b) => a.id.localeCompare(b.id)) })

describe('undoing everything after random writer edits and assistant changes', () => {
  // The writer edits names, bodies and the list of entries; the assistant edits roles, events and map cells
  // and adds entries of its own. Neither writes what the other does, so nothing conflicts.
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('seed %i', (seed) => {
    const rng = random(seed)
    const start = blankProject('Random')
    start.entities = ['a', 'b', 'c'].map((name) => newEntity('character', name))
    start.maps = [
      {
        kind: 'tiles',
        id: 'map_1',
        name: 'M',
        tileset: 'paperhex',
        cells: {},
        places: [],
        labels: [],
        edges: [],
        journeys: [],
      },
    ]
    open(start)
    const originals = start.entities.map((e) => e.id)
    const theirs: Recipe[] = []
    let n = 0
    const writer = [
      () => S().update((d) => void (d.title = `Title ${n}`), 'title'),
      () => {
        const at = rng.int(project().entities.length + 1)
        S().update((d) => void (d.entities[at] && (d.entities[at].name = `Name ${n}`)), `name:${at}`)
      },
      () =>
        S().update((d) => void d.entities.splice(rng.int(d.entities.length + 1), 0, newEntity('character', `w${n}`))),
      () => S().update((d) => void d.entities.splice(rng.int(d.entities.length), 1)),
      () => S().update((d) => void (d.entities = d.entities.toReversed())),
      () => S().update((d) => void (d.chapters[0].body += ` word${n}`), 'body'),
      () => {
        // Like the word log: part of the step before it. With no step yet there would be nothing to undo.
        if (S().past.length) S().update((d) => void (d.writingLog.day = n), undefined, { history: false })
      },
    ]
    const assistantChanges: (() => Recipe)[] = [
      () => {
        const id = originals[rng.int(originals.length)]
        const role = `Role ${n}`
        return (d) => {
          const e = d.entities.find((x) => x.id === id)
          if (e) e.role = role
        }
      },
      () => {
        const event = newEvent(project().lanes[0].id, n)
        return (d) => void d.events.push(event)
      },
      () => {
        const cell = `${rng.int(4)},${rng.int(4)}`
        const terrain = `tile${n}`
        return (d) => {
          const m = d.maps[0]
          if (m.kind === 'tiles') m.cells[cell] = { terrain }
        }
      },
      () => {
        const entity = newEntity('lore', `theirs${n}`)
        return (d) => void d.entities.push(entity)
      },
    ]
    // Fewer steps than the history keeps, so that everything can be undone.
    for (n = 0; n < 70; n++) {
      if (rng.int(3) > 0) writer[rng.int(writer.length)]()
      else {
        const change = assistantChanges[rng.int(assistantChanges.length)]()
        if (S().applyAssistant(change, 'Theirs')) theirs.push(change)
      }
    }
    while (S().past.length) S().undo()
    const undone = content(project())

    // What should be left: the story as it began with only the assistant's changes.
    open(start)
    for (const change of theirs) S().applyAssistant(change, 'Theirs')
    const expected = content(project())

    // Entries the assistant added keep their own place among those the writer reordered.
    expect(byId(undone)).toEqual(byId(expected))
    expect(undone.entities.map((e) => e.id).filter((id) => originals.includes(id))).toEqual(originals)
  })
})
