import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, change, entry, openSample, project, readRefusal, refusal } from '../../test/assistant'
import { useStore } from '../store'
import { CONFIRM_TIMEOUT_MS } from './confirm'
import type { Schema } from './jsonSchema'
import { callTool, HANDLERS, setConfirm } from './registry'
import { TOOLS } from './schemas'
import type { Handler } from './tool'

beforeEach(() => void openSample())
afterEach(() => {
  setConfirm(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Every object schema within `schema`, itself included. */
function objectsIn(schema: Schema): Schema[] {
  const inner = [...Object.values(schema.properties ?? {}), ...(schema.items ? [schema.items] : [])]
  return [...(schema.type === 'object' ? [schema] : []), ...inner.flatMap(objectsIn)]
}

const tamsin = () => ({ type: 'entry', id: entry('Tamsin Reed').id })

/** Puts up a dialog that stays open until the returned function answers it. */
function heldDialog() {
  let answer!: (ok: boolean) => void
  const held = new Promise<boolean>((resolve) => void (answer = resolve))
  setConfirm(() => held)
  return answer
}

describe('tool definitions', () => {
  it('have one handler each, and only those', () => {
    const names = TOOLS.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
    expect(Object.keys(HANDLERS).toSorted()).toEqual(names.toSorted())
  })

  it('take no unknown properties, and describe each one', () => {
    for (const tool of TOOLS) {
      for (const object of objectsIn(tool.input)) expect(object.additionalProperties, tool.name).toBe(false)
      expect(tool.description.length, tool.name).toBeGreaterThan(20)
      for (const key of tool.input.required) expect(tool.input.properties, tool.name).toHaveProperty(key)
    }
  })

  it('ask every changing tool which story it means', () => {
    for (const tool of TOOLS) expect(tool.input.required.includes('storyId'), tool.name).toBe(!tool.readOnly)
    expect(TOOLS.filter((t) => t.destructive).map((t) => t.name)).toEqual(['delete_item'])
  })

  it('can be bundled by the bridge: nothing but types is imported', () => {
    for (const file of ['schemas.ts', 'jsonSchema.ts']) {
      const source = readFileSync(`src/lib/assistant/${file}`, 'utf8')
      expect(source.match(/^import (?!type ).*/gm), file).toBeNull()
    }
  })
})

describe('a call that is withdrawn', () => {
  it('does not run when still waiting its turn', async () => {
    const answer = heldDialog()
    const first = callTool('delete_item', { storyId: project().id, ...tamsin() })
    const controller = new AbortController()
    const input = { storyId: project().id, name: 'Never' }
    const second = callTool('save_entry', { ...input, kind: 'lore' }, controller.signal)
    controller.abort()
    answer(false)
    await first
    expect(await second).toEqual({ ok: false, error: 'The call was cancelled before it ran.' })
    expect(entry('Never')).toBeUndefined()
  })

  it('closes its question and deletes nothing', async () => {
    let seen: AbortSignal | undefined
    setConfirm((_question, signal) => {
      seen = signal
      return new Promise(() => undefined)
    })
    const controller = new AbortController()
    const running = callTool('delete_item', { storyId: project().id, ...tamsin() }, controller.signal)
    await vi.waitFor(() => expect(seen).toBeDefined())
    controller.abort()
    expect(await running).toEqual({ ok: false, error: 'The call was cancelled, so it was kept.' })
    expect(seen!.aborted).toBe(true)
    expect(entry('Tamsin Reed')).toBeDefined()
  })
})

describe('callTool', () => {
  it('names the tools when asked for one that does not exist', async () => {
    expect(await readRefusal('write_chapter')).toContain('There is no tool "write_chapter". The tools are: get_story')
    expect(await readRefusal('__proto__')).toContain('There is no tool')
  })

  it('refuses input that does not fit the schema', async () => {
    expect(await readRefusal('read_chapter')).toBe('input.chapterId is required')
    expect(await refusal('update_chapter', { chapterId: 'x', body: 'New text' })).toContain('not a known property')
  })

  it('takes a call without input', async () => {
    expect((await callTool('get_story')).ok).toBe(true)
  })

  it('refuses when no story is open', async () => {
    useStore.setState({ project: null })
    expect(await readRefusal('get_story')).toContain('No story is open')
  })

  it('refuses a change meant for another story', async () => {
    const before = project()
    const result = await callTool('create_volume', { storyId: 'prj_other', title: 'X' })
    expect(result).toEqual({ ok: false, error: expect.stringContaining('The writer switched stories') })
    expect(project()).toBe(before)
  })

  it('turns an unexpected failure into a message', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(HANDLERS as Record<string, Handler>, 'get_story').mockImplementation(() => {
      throw new Error('boom')
    })
    expect(await readRefusal('get_story')).toBe('Takuri could not do that: boom')
  })

  it('runs calls one at a time, in the order they came', async () => {
    const answer = heldDialog()
    const done: string[] = []
    const storyId = project().id
    const first = callTool('delete_item', { storyId, type: 'entry', id: entry('Tamsin Reed').id }).then(() =>
      done.push('delete'),
    )
    const second = callTool('list_entries').then((r) => {
      done.push('list')
      return r
    })
    await new Promise((r) => setTimeout(r))
    expect(done).toEqual([])
    answer(true)
    await first
    const listed = await second
    expect(done).toEqual(['delete', 'list'])
    expect(listed.ok && JSON.stringify(listed.data)).not.toContain('Tamsin Reed')
  })

  it('checks the story when the call runs, not when it was queued', async () => {
    const answer = heldDialog()
    const storyId = project().id
    const first = callTool('delete_item', { storyId, type: 'entry', id: entry('Tamsin Reed').id })
    const second = callTool('create_volume', { storyId, title: 'Late' })
    await new Promise((r) => setTimeout(r))
    openSample()
    answer(true)
    for (const result of await Promise.all([first, second]))
      expect(result).toEqual({ ok: false, error: expect.stringContaining('switched stories') })
    expect(entry('Tamsin Reed')).toBeDefined()
    expect(project().volumes.map((v) => v.title)).not.toContain('Late')
  })
})

describe('delete_item', () => {
  it('keeps everything without a dialog to ask with', async () => {
    expect(await refusal('delete_item', tamsin())).toContain('cannot ask the writer')
  })

  it('asks what would go, and keeps it when the writer says no', async () => {
    const confirm = vi.fn(async () => false)
    setConfirm(confirm)
    expect(await refusal('delete_item', tamsin())).toContain('The writer kept it')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Delete Tamsin Reed?', confirmLabel: 'Delete' }),
      expect.any(AbortSignal),
    )
  })

  it('closes the dialog and keeps it when the writer does not answer in two minutes', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    setConfirm((_, s) => {
      signal = s
      return new Promise(() => {})
    })
    const result = refusal('delete_item', tamsin())
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT_MS - 1)
    expect(signal!.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await result).toBe('The writer did not answer, so it was kept.')
    expect(signal!.aborted).toBe(true)
  })

  it('keeps it when the dialog fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    setConfirm(async () => {
      throw new Error('gone')
    })
    expect(await refusal('delete_item', tamsin())).toContain('gone')
  })

  it('says when what was asked about is gone by the time of the answer', async () => {
    const id = entry('Tamsin Reed').id
    setConfirm(async () => {
      useStore.getState().update((d) => void (d.entities = d.entities.filter((e) => e.id !== id)))
      return true
    })
    const result = await callTool('delete_item', { storyId: project().id, type: 'entry', id })
    expect(result).toEqual({ ok: false, error: expect.stringContaining('There is no codex entry') })
  })

  it('deletes a confirmed entry and its references, as a change the writer can revert', async () => {
    setConfirm(async () => true)
    const before = project()
    const { id } = tamsin()
    expect(await change('delete_item', tamsin())).toEqual({ deleted: id })
    expect(project().entities.some((e) => e.id === id)).toBe(false)
    expect(project().events.some((e) => e.entityIds.includes(id))).toBe(false)
    const [activity] = useStore.getState().activity
    expect(activity.summary).toBe('Deleted Tamsin Reed')
    expect(useStore.getState().revertAssistant(activity.id).ok).toBe(true)
    expect({ ...project(), updatedAt: 0 }).toEqual({ ...before, updatedAt: 0 })
    expect((await call<{ total: number }>('list_entries')).total).toBe(before.entities.length)
  })
})
