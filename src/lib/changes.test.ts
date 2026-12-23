import { describe, expect, it } from 'vitest'
import { changesNothing, compose, diff, reapply, revert } from './changes'

interface Item {
  id: string
  name?: string
  note?: string
  body?: string
  updatedAt?: number
  volumeId?: string
}

interface Story {
  title: string
  items: Item[]
  volumes: Item[]
  cells: Record<string, { terrain?: string; feature?: string }>
  tags: string[]
  updatedAt: number
}

const route = (...stops: string[]) => ({ stops })

const story = (): Story => ({
  title: 'T',
  items: [
    { id: 'a', name: 'Ash' },
    { id: 'b', name: 'Birch' },
    { id: 'c', name: 'Cedar' },
  ],
  volumes: [{ id: 'v1' }],
  cells: { '0,0': { terrain: 'snow' } },
  tags: ['x'],
  updatedAt: 1,
})

/** `base` with some of its fields replaced, sharing the rest, as immer does. */
const edit = (base: Story, patch: Partial<Story>): Story => ({ ...base, ...patch })
const rename = (s: Story, id: string, patch: Partial<Item>) =>
  edit(s, { items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })
const ids = (s: Story) => s.items.map((x) => x.id)

describe('diff, revert and reapply', () => {
  it('records nothing for identical or equal stories', () => {
    const s = story()
    expect(changesNothing(diff(s, s))).toBe(true)
    expect(diff(s, structuredClone(s))).toEqual({ kind: 'record', keys: [] })
  })

  it('takes a change back and makes it again, keeping untouched parts as the same objects', () => {
    const before = story()
    const after = edit(rename(before, 'b', { name: 'Beech' }), { title: 'U', tags: ['x', 'y'] })
    const change = diff(before, after)
    const back = revert(after, change)
    expect(back.conflicts).toEqual([])
    expect(back.value).toEqual(before)
    expect(back.value.items[0]).toBe(after.items[0])
    expect(back.value.cells).toBe(after.cells)
    expect(reapply(back.value, change).value).toEqual(after)
  })

  it('returns the same object when there is nothing left to take back', () => {
    const before = story()
    const change = diff(before, rename(before, 'a', { name: 'Alder' }))
    expect(revert(before, change).value).toBe(before)
  })

  it('removes added records and restores removed ones near their old place', () => {
    const before = story()
    const after = edit(before, { items: [before.items[0], before.items[2], { id: 'd' }] })
    const change = diff(before, after)
    expect(ids(revert(after, change).value)).toEqual(['a', 'b', 'c'])
    // Someone else added one at the front since: b still follows a.
    const later = edit(after, { items: [{ id: 'z' }, ...after.items] })
    const back = revert(later, change)
    expect(back.conflicts).toEqual([])
    expect(ids(back.value)).toEqual(['z', 'a', 'b', 'c'])
    expect(ids(reapply(back.value, change).value)).toEqual(['z', 'a', 'c', 'd'])
  })

  it('falls back to the old position when the record before it is gone, and restores runs in order', () => {
    const before = story()
    const change = diff(before, edit(before, { items: [before.items[0]] }))
    const now = edit(before, { items: [{ id: 'z' }] })
    expect(ids(revert(now, change).value)).toEqual(['z', 'b', 'c'])
    expect(ids(revert(edit(before, { items: [before.items[0]] }), change).value)).toEqual(['a', 'b', 'c'])
  })

  it('restores a new order without disturbing records added since', () => {
    const before = story()
    const [a, b, c] = before.items
    const after = edit(before, { items: [c, a, b] })
    const change = diff(before, after)
    const back = revert(edit(after, { items: [c, { id: 'n' }, a, b] }), change)
    expect(back.conflicts).toEqual([])
    expect(ids(back.value)).toEqual(['a', 'n', 'b', 'c'])
    expect(ids(reapply(back.value, change).value)).toEqual(['c', 'n', 'a', 'b'])
  })

  it('reports an order changed again since, and rearranges it only when forced', () => {
    const before = story()
    const [a, b, c] = before.items
    const change = diff(before, edit(before, { items: [c, a, b] }))
    const now = edit(before, { items: [b, c, a] })
    expect(revert(now, change).conflicts).toEqual([{ path: ['items'], reason: 'changed' }])
    expect(revert(now, change).value).toBe(now)
    expect(ids(revert(now, change, { force: true }).value)).toEqual(['a', 'b', 'c'])
  })

  it('keeps changes to different fields of one record apart', () => {
    const before = story()
    const theirs = rename(before, 'a', { name: 'Alder', updatedAt: 5 })
    const change = diff(before, theirs)
    const mine = rename(theirs, 'a', { note: 'mine', updatedAt: 9 })
    const back = revert(mine, change)
    expect(back.conflicts).toEqual([])
    expect(back.value.items[0]).toEqual({ id: 'a', name: 'Ash', note: 'mine', updatedAt: 9 })
  })

  it('reports a value changed since, leaving it alone unless forced', () => {
    const before = story()
    const after = edit(rename(before, 'a', { name: 'Alder' }), { title: 'U' })
    const change = diff(before, after)
    const now = rename(after, 'a', { name: 'Aspen' })
    const back = revert(now, change)
    expect(back.conflicts).toEqual([{ path: ['items', 'a', 'name'], reason: 'changed' }])
    expect(back.value.items[0].name).toBe('Aspen')
    expect(back.value.title).toBe('T')
    const forced = revert(now, change, { force: true })
    expect(forced.conflicts).toEqual([])
    expect(forced.value.items[0].name).toBe('Ash')
  })

  it('reports an added record that was edited since', () => {
    const before = story()
    const after = edit(before, { items: [...before.items, { id: 'd', name: 'Date' }] })
    const change = diff(before, after)
    const now = rename(after, 'd', { name: 'Dogwood' })
    expect(revert(now, change).conflicts).toEqual([{ path: ['items', 'd'], reason: 'changed' }])
    expect(ids(revert(now, change).value)).toContain('d')
    expect(ids(revert(now, change, { force: true }).value)).not.toContain('d')
  })

  it('does not count a later touch as an edit', () => {
    const before = story()
    const after = edit(before, { items: [...before.items, { id: 'd', updatedAt: 1 }] })
    const back = revert(rename(after, 'd', { updatedAt: 2 }), diff(before, after))
    expect(back.conflicts).toEqual([])
    expect(ids(back.value)).toEqual(['a', 'b', 'c'])
  })

  it('reports a record that no longer exists, even when forced', () => {
    const before = story()
    const change = diff(before, rename(before, 'b', { name: 'Beech' }))
    const now = edit(before, { items: [before.items[0]] })
    const back = revert(now, change, { force: true })
    expect(back.conflicts).toEqual([{ path: ['items', 'b'], reason: 'gone' }])
    expect(back.value).toBe(now)
  })

  it('never removes a record holding text written since, even when forced', () => {
    const before = story()
    const after = edit(before, { items: [...before.items, { id: 'd', body: '' }] })
    const back = revert(rename(after, 'd', { body: 'Once upon a time.' }), diff(before, after), { force: true })
    expect(back.conflicts).toEqual([{ path: ['items', 'd'], reason: 'written' }])
    expect(back.value.items.at(-1)?.body).toBe('Once upon a time.')
  })

  it('never removes a record that others have since been put in', () => {
    const before = story()
    const after = edit(before, { volumes: [...before.volumes, { id: 'v2' }] })
    const now = edit(after, { items: [...after.items, { id: 'd', volumeId: 'v2' }] })
    const back = revert(now, diff(before, after), { force: true })
    expect(back.conflicts).toEqual([{ path: ['volumes', 'v2'], reason: 'used' }])
    expect(back.value.volumes).toHaveLength(2)
  })

  it('removes a record together with what the same change put in it', () => {
    const before = story()
    const after = edit(before, {
      volumes: [...before.volumes, { id: 'v2' }],
      items: [...before.items, { id: 'd', volumeId: 'v2' }],
    })
    expect(revert(after, diff(before, after)).value).toEqual(before)
  })

  it('handles object keys added and removed, like map cells', () => {
    const before = story()
    const after = edit(before, { cells: { '1,0': { terrain: 'ice' } } })
    const change = diff(before, after)
    const now = edit(after, { cells: { ...after.cells, '2,0': { feature: 'town-1' } } })
    expect(revert(now, change).value.cells).toEqual({ ...before.cells, '2,0': { feature: 'town-1' } })
  })

  it('compares lists without ids, or with repeated ids, as one value', () => {
    const before = { list: [{ id: 'a' }, { id: 'a' }] as { id: string; n?: number }[] }
    const after = { list: [{ id: 'a' }] }
    expect(diff(before, after)).toEqual({
      kind: 'record',
      keys: [['list', { kind: 'value', before: before.list, after: after.list }]],
    })
    expect(revert(after, diff(before, after)).value).toEqual(before)
  })

  it('never assigns __proto__', () => {
    const before = JSON.parse('{"rest":{}}') as object
    const after = JSON.parse('{"rest":{"__proto__":{"polluted":true},"ok":1}}') as object
    const made = reapply(before, diff(before, after)).value as { rest: Record<string, unknown> }
    expect(made.rest.ok).toBe(1)
    expect(Object.getPrototypeOf(made.rest)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('reads only a record’s own keys', () => {
    const before = { stats: {} as Record<string, number> }
    const after = { stats: { constructor: 2 } as Record<string, number> }
    const change = diff(before, after)
    expect(revert(after, change).value).toEqual(before)
    expect(reapply(before, change).value).toEqual(after)
  })
})

/** A story part with one list of each kind that is compared item by item. */
const lists = () => ({
  places: [{ at: '0,0', locationId: 'a' }],
  edges: [{ at: '0,0', side: 'e', river: true }] as { at: string; side: string; river?: boolean; road?: boolean }[],
  fields: [{ key: 'age', value: '19' }],
  tags: ['x'],
})
type Lists = ReturnType<typeof lists>

describe('lists without ids', () => {
  /** The assistant's change, something the writer added after it, and the change taken back. */
  function revertAfter(theirs: (l: Lists) => void, mine: (l: Lists) => void) {
    const before = lists()
    const after = structuredClone(before)
    theirs(after)
    const now = structuredClone(after)
    mine(now)
    return revert(now, diff(before, after))
  }

  it.each<[keyof Lists, (l: Lists) => void, (l: Lists) => void]>([
    [
      'places',
      (l) => l.places.push({ at: '1,0', locationId: 'b' }),
      (l) => l.places.push({ at: '2,0', locationId: 'c' }),
    ],
    [
      'edges',
      (l) => l.edges.push({ at: '0,0', side: 'ne', road: true }),
      (l) => l.edges.push({ at: '0,0', side: 'nw' }),
    ],
    [
      'fields',
      (l) => l.fields.push({ key: 'eyes', value: 'grey' }),
      (l) => l.fields.push({ key: 'home', value: 'Vell' }),
    ],
    ['tags', (l) => l.tags.push('theirs'), (l) => l.tags.push('mine')],
  ])('keeps what the writer added to %s when a change is taken back', (name, theirs, mine) => {
    const expected = lists()
    mine(expected)
    const back = revertAfter(theirs, mine)
    expect(back.conflicts).toEqual([])
    expect(back.value[name]).toEqual(expected[name])
  })

  it('restores one fact’s value without touching the others', () => {
    const back = revertAfter(
      (l) => void (l.fields[0].value = '20'),
      (l) => l.fields.push({ key: 'eyes', value: 'grey' }),
    )
    expect(back.value.fields).toEqual([
      { key: 'age', value: '19' },
      { key: 'eyes', value: 'grey' },
    ])
  })

  it('reports an item changed since', () => {
    const back = revertAfter(
      (l) => void l.places.push({ at: '1,0', locationId: 'b' }),
      (l) => void (l.places[1].locationId = 'c'),
    )
    expect(back.conflicts).toEqual([{ path: ['places', '1,0'], reason: 'changed' }])
  })

  it('takes an item out even when the writer has since repeated another', () => {
    const back = revertAfter(
      (l) => void l.tags.push('theirs'),
      (l) => void l.tags.push('x'),
    )
    expect(back.conflicts).toEqual([])
    expect(back.value.tags).toEqual(['x', 'x'])
  })

  it('keeps a route in order through adding and rearranging at once', () => {
    const before = { stops: ['a', 'b', 'c'] }
    const after = { stops: ['c', 'a', 'b', 'd'] }
    const change = diff(before, after)
    expect(reapply(before, change).value).toEqual(after)
    expect(revert(after, change).value).toEqual(before)
  })

  it.each([
    ['added a return, the writer a stop', ['a', 'b'], ['a', 'b', 'a'], ['a', 'b', 'a', 'c'], ['a', 'b', 'c']],
    [
      'added a stop to a round trip',
      ['a', 'b', 'a'],
      ['a', 'b', 'a', 'c'],
      ['d', 'a', 'b', 'a', 'c'],
      ['d', 'a', 'b', 'a'],
    ],
    ['took a return out', ['a', 'b', 'a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'a', 'c']],
    ['replaced the route', ['a', 'b', 'a'], ['c', 'd'], ['c', 'd', 'e'], ['a', 'b', 'a', 'e']],
  ])('keeps the writer’s stops when forced, the change having %s', (_what, before, after, now, expected) => {
    const change = diff(route(...before), route(...after))
    expect(revert(route(...now), change)).toEqual({
      value: route(...now),
      conflicts: [{ path: ['stops'], reason: 'changed' }],
    })
    expect(revert(route(...now), change, { force: true }).value).toEqual(route(...expected))
    expect(revert(route(...after), change).value).toEqual(route(...before))
  })

  it('compares a list that repeats a key, or has an item without one, as one value', () => {
    for (const [before, after] of [
      [
        ['a', 'b', 'a'],
        ['a', 'b'],
      ],
      [[1, 2], [1]],
      [[{ name: 'x' }], []],
    ])
      expect(diff(before, after)).toEqual({ kind: 'value', before, after })
  })
})

describe('compose', () => {
  it('joins two steps, leaving out what happened between them', () => {
    const start = story()
    const one = edit(start, { title: 'U' })
    const prior = diff(start, one)
    const between = rename(one, 'a', { name: 'Alder' })
    const next = edit(between, { title: 'V' })
    const joined = compose(prior, between, next)!
    expect(revert(next, joined).value).toEqual(edit(between, { title: 'T' }))
  })

  it('refuses when what happened between touched the same value', () => {
    const start = story()
    const one = edit(start, { title: 'U' })
    const between = edit(one, { title: 'theirs' })
    expect(compose(diff(start, one), between, edit(between, { title: 'V' }))).toBeUndefined()
  })
})
