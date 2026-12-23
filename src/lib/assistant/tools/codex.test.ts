import { beforeEach, describe, expect, it } from 'vitest'
import { call, change, entry, openSample, project, readRefusal, refusal } from '../../../test/assistant'
import { useStore } from '../../store'

beforeEach(() => void openSample())

const currentSefa = () => entry('Sefa Marrow')

describe('list_entries', () => {
  it('lists entries by name, filtered by kind and words', async () => {
    const all = await call<any>('list_entries')
    expect(all.total).toBe(project().entities.length)
    const places = await call<any>('list_entries', { kind: 'location' })
    expect(places.entries.every((e: any) => e.kind === 'location')).toBe(true)
    const archivist = await call<any>('list_entries', { query: 'archivist' })
    expect(archivist.entries.map((e: any) => e.name)).toContain('Oduya Kest')
  })
})

describe('get_entry', () => {
  it('gives the whole entry with names beside ids', async () => {
    const { id } = currentSefa()
    const data = await call<any>('get_entry', { entryId: id })
    expect(data).toMatchObject({ entryId: id, name: 'Sefa Marrow', powerSystem: { name: 'Kindling' } })
    expect(data.progression[0].tierName).toBe(project().powerSystems[0].tiers[data.progression[0].tier].name)
    expect(data.relationships).toContainEqual({ from: 'Oduya Kest', label: 'mentors', to: 'Sefa Marrow' })
  })

  it('pages long notes', async () => {
    useStore.getState().update((d) => void (d.entities[0].body = 'n'.repeat(9000)))
    const entryId = project().entities[0].id
    const one = await call<any>('get_entry', { entryId })
    const two = await call<any>('get_entry', { entryId, cursor: one.nextCursor })
    expect([one.notes.length, two.notes.length, two.nextCursor]).toEqual([8000, 1000, undefined])
  })

  it('refuses an unknown entry', async () => {
    expect(await readRefusal('get_entry', { entryId: 'x' })).toContain('Take the id from list_entries')
  })
})

describe('find_mentions', () => {
  it('lists the chapters naming an entry, with passages', async () => {
    const { chapters } = await call<any>('find_mentions', { entryId: entry('Sefa Marrow').id })
    expect(chapters[0]).toMatchObject({ number: 1, title: 'The Girl Who Forgot Her Mother' })
    expect(chapters[0].count).toBeGreaterThan(0)
    expect(chapters[0].excerpts.length).toBeLessThanOrEqual(3)
    expect(chapters[0].excerpts[0]).toContain('Sefa')
  })

  it('counts links to a very short name, without passages', async () => {
    const { entryId } = await change<any>('save_entry', { kind: 'lore', name: 'Ox' })
    useStore.getState().update((d) => void (d.chapters[0].body = 'An [[Ox]] came.'))
    const { chapters } = await call<any>('find_mentions', { entryId })
    expect(chapters).toEqual([expect.objectContaining({ count: 0, excerpts: [] })])
    expect(await readRefusal('find_mentions', { entryId: 'x' })).toContain('no codex entry')
  })
})

describe('save_entry', () => {
  it('creates an entry with everything given', async () => {
    const parentId = entry('Emberfall').id
    const { entryId } = await change<any>('save_entry', {
      kind: 'character',
      name: 'Ilsa Venn',
      aliases: ['The Ferrywoman'],
      summary: 'Rows the dead.',
      notes: 'Quiet.',
      role: 'Ally',
      status: 'missing',
      tags: ['river'],
      facts: [{ key: 'Age', value: '40' }],
      parentId,
      powerSystemId: project().powerSystems[0].id,
      color: '#112233',
    })
    expect(project().entities.find((e) => e.id === entryId)).toMatchObject({
      kind: 'character',
      name: 'Ilsa Venn',
      body: 'Quiet.',
      status: 'missing',
      fields: [{ key: 'Age', value: '40' }],
      parentId,
      color: '#112233',
    })
    expect(useStore.getState().activity[0].summary).toBe('Added Ilsa Venn')
  })

  it('changes only what is given, merging facts and appending notes', async () => {
    const id = entry('Sefa Marrow').id
    const before = entry('Sefa Marrow')
    await change('save_entry', {
      entryId: id,
      facts: [
        { key: 'Scar', value: 'left hand' },
        { key: 'scar', value: 'right hand' },
        { key: before.fields[0].key.toUpperCase(), value: '' },
      ],
      appendNotes: 'New note.',
    })
    const after = entry('Sefa Marrow')
    expect(after.summary).toBe(before.summary)
    expect(after.fields).toEqual([...before.fields.slice(1), { key: 'Scar', value: 'right hand' }])
    expect(after.body.endsWith('\n\nNew note.')).toBe(true)
    expect(after.body.startsWith(before.body.trimEnd())).toBe(true)
  })

  it('appends to empty notes, clears links and sets faction members', async () => {
    const order = entry('Order of the Lantern')
    const sefa = entry('Sefa Marrow')
    const { entryId } = await change<any>('save_entry', { kind: 'lore', name: 'Ashlore' })
    await change('save_entry', { entryId, appendNotes: 'First.' })
    expect(entry('Ashlore').body).toBe('First.')
    await change('save_entry', { entryId: order.id, memberIds: [sefa.id] })
    expect(entry('Order of the Lantern').memberIds).toEqual([sefa.id])
    await change('save_entry', { entryId: sefa.id, parentId: '', powerSystemId: '' })
    expect(entry('Sefa Marrow').parentId).toBeUndefined()
    expect(entry('Sefa Marrow').powerSystemId).toBeUndefined()
  })

  it('says when nothing changed', async () => {
    const e = entry('Sefa Marrow')
    expect(await change('save_entry', { entryId: e.id, summary: e.summary })).toMatchObject({ changed: false })
  })

  it('refuses a name already taken', async () => {
    expect(await refusal('save_entry', { kind: 'lore', name: 'sefa marrow' })).toContain('already answers to')
    expect(await refusal('save_entry', { kind: 'lore', name: 'New', aliases: ['the Archivist'] })).toContain(
      'Oduya Kest',
    )
    const e = entry('Sefa Marrow')
    await change('save_entry', { entryId: e.id, name: 'Sefa Marrow' })
  })

  it('refuses what does not fit the entry', async () => {
    const sefa = entry('Sefa Marrow').id
    const town = entry('Emberfall').id
    expect(await refusal('save_entry', { name: 'X' })).toContain('needs a kind and a name')
    expect(await refusal('save_entry', { kind: 'lore', name: '   ' })).toContain('needs a kind and a name')
    expect(await refusal('save_entry', { entryId: 'x', name: 'X' })).toContain('no codex entry')
    expect(await refusal('save_entry', { entryId: sefa, kind: 'item' })).toContain('cannot change kind')
    expect(await refusal('save_entry', { entryId: sefa, notes: 'a', appendNotes: 'b' })).toContain('not both')
    expect(await refusal('save_entry', { entryId: town, role: 'Mentor' })).toContain('for characters')
    expect(await refusal('save_entry', { entryId: sefa, memberIds: [] })).toContain('Only a faction')
    expect(await refusal('save_entry', { entryId: entry('Order of the Lantern').id, memberIds: ['x'] })).toContain(
      'no codex entry',
    )
    expect(await refusal('save_entry', { entryId: sefa, parentId: entry('Oduya Kest').id })).toContain(
      'must be a location',
    )
    expect(await refusal('save_entry', { entryId: sefa, powerSystemId: 'ps_x' })).toContain('no power system')
    expect(await refusal('save_entry', { entryId: sefa, color: 'red' })).toContain('must match')
  })

  it('refuses to put a location inside itself', async () => {
    const outer = entry('Emberfall').id
    const { entryId: inner } = await change<any>('save_entry', { kind: 'location', name: 'Cellar', parentId: outer })
    expect(await refusal('save_entry', { entryId: outer, parentId: inner })).toContain('cannot be the parent')
    expect(await refusal('save_entry', { entryId: outer, parentId: outer })).toContain('cannot be the parent')
  })
})

describe('record_progress', () => {
  it('adds a step and changes it', async () => {
    const chapterId = project().chapters[1].id
    const count = currentSefa().progression.length
    const { progressId } = await change<any>('record_progress', {
      entryId: currentSefa().id,
      chapterId,
      tier: 2,
      stats: [{ name: 'Will', value: 7 }],
    })
    expect(currentSefa().progression).toHaveLength(count + 1)
    await change('record_progress', {
      entryId: currentSefa().id,
      progressId,
      tier: -1,
      chapterId: '',
      stats: [{ name: 'Memory', value: 2 }],
      note: 'Paid.',
    })
    const step = currentSefa().progression.at(-1)!
    expect(step).toMatchObject({ id: progressId, stats: { Will: 7, Memory: 2 }, note: 'Paid.' })
    expect(step.tier).toBeUndefined()
    expect(step.chapterId).toBeUndefined()
  })

  it('refuses what the power system does not have', async () => {
    const entryId = currentSefa().id
    expect(await refusal('record_progress', { entryId: entry('Emberfall').id })).toContain('no power system')
    expect(await refusal('record_progress', { entryId: 'x' })).toContain('no codex entry')
    expect(await refusal('record_progress', { entryId, progressId: 'x' })).toContain('no progression step')
    expect(await refusal('record_progress', { entryId, chapterId: 'x' })).toContain('no chapter')
    expect(await refusal('record_progress', { entryId, tier: 99 })).toContain('tiers, numbered from 0')
    expect(await refusal('record_progress', { entryId, stats: [{ name: '__proto__', value: 1 }] })).toContain(
      'has no stat',
    )
  })
})

describe('save_power_system', () => {
  it('creates a system, then renames and adds tiers and stats', async () => {
    const { powerSystemId } = await change<any>('save_power_system', {
      name: 'Tides',
      addStats: ['Depth', 'Depth'],
      tiers: [{ name: 'Ebb' }],
    })
    const made = () => project().powerSystems.find((s) => s.id === powerSystemId)!
    expect(made()).toMatchObject({ name: 'Tides', stats: ['Depth'], tiers: [{ name: 'Ebb', description: '' }] })
    const tierId = made().tiers[0].id
    await change('save_power_system', {
      powerSystemId,
      addStats: ['Pull'],
      tiers: [
        { tierId, description: 'Low water.' },
        { name: 'Flood', color: '#000000' },
      ],
    })
    expect(made().stats).toEqual(['Depth', 'Pull'])
    expect(made().tiers.map((t) => [t.name, t.description])).toEqual([
      ['Ebb', 'Low water.'],
      ['Flood', ''],
    ])
  })

  it('refuses a system or tier without a name or that does not exist', async () => {
    expect(await refusal('save_power_system', {})).toContain('needs a name')
    expect(await refusal('save_power_system', { powerSystemId: 'x', name: 'N' })).toContain('no power system')
    expect(await refusal('save_power_system', { name: 'N', tiers: [{ tierId: 't_x' }] })).toContain('no tier')
    expect(await refusal('save_power_system', { name: 'N', tiers: [{}] })).toContain('tier needs a name')
  })
})
