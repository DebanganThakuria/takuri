// Change sets: what differs between two versions of the story, record by record, so one change can be taken
// back or made again later without touching anything else that happened in between.
//
// Records are compared by key, and lists item by item where each item can be told apart (see `keyOf`); every
// other value (text, numbers, other lists) is one value. A forced revert still merges a list of names that
// repeats one, such as the stops of a journey, so that what was added to it since stays. Parts that are the same object in both versions are
// skipped, so the work follows what changed.

/** Where an added or removed item sat in its list: its position and the key of the item before it. */
interface Place {
  index: number
  previous?: string
}

/** A tree that mirrors the story down to what differs. */
export type Change =
  /** One value. `undefined` means absent; `place` is set for an item added to or removed from a list. */
  | { kind: 'value'; before: unknown; after: unknown; place?: Place }
  /** An object, by key. */
  | { kind: 'record'; keys: [string, Change][] }
  /** A list, by item key; `order` holds the keys in both versions when their relative order differs. */
  | { kind: 'list'; items: [string, Change][]; order?: { before: string[]; after: string[] } }

/** A part of a change that was not applied. */
export interface Conflict {
  /** The field names and item keys leading to it. */
  path: string[]
  /**
   * `changed`: the value is not what the change left; forcing applies it anyway. The others cannot be forced:
   * `gone` (the record it belongs to no longer exists), `written` (a record to be removed holds text written
   * since) and `used` (something has since been put in a record to be removed).
   */
  reason: 'changed' | 'gone' | 'written' | 'used'
}

/** A story (or part of one) with a change applied, and the parts of the change that were left out. */
interface Applied<T> {
  value: T
  conflicts: Conflict[]
}

/** When a record was last touched: restored with its record's other fields, never a conflict. */
const TOUCHED = 'updatedAt'

/**
 * What Takuri keeps up to date by itself, so records differing only in this hold the same data: when a record
 * was touched, and the text around a suggestion's passage, which follows the writer's typing.
 */
const KEPT_UP = new Set([TOUCHED, 'prefix', 'suffix'])

/** Keys through which a record sits in, or is tied to, another one that must then not be removed. */
const HOLDER_KEYS = ['volumeId', 'laneId', 'from', 'to']

type Fields = Record<string, unknown>

const isRecord = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A field of a record, never one inherited from its prototype. */
const own = (record: Fields, key: string) => (Object.hasOwn(record, key) ? record[key] : undefined)

/** The keys of two records, without `__proto__`, which must never be assigned. */
const keysOf = (a: Fields, b: Fields) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== '__proto__')

/**
 * What tells an item of a list from the others: a record's id, the field that plays that part (the hex of a map
 * place, the hex and side of an edge, the name of a fact), or a string itself.
 */
function keyOf(item: unknown): string | undefined {
  if (typeof item === 'string') return item
  if (!isRecord(item)) return undefined
  if (typeof item.id === 'string') return item.id
  if (typeof item.at === 'string') return typeof item.side === 'string' ? `${item.at} ${item.side}` : item.at
  return typeof item.key === 'string' ? item.key : undefined
}

/** Whether every item of a list has a key, so a change can be applied to it item by item. */
const isKeyed = (v: unknown): v is unknown[] => Array.isArray(v) && v.every((item) => keyOf(item) !== undefined)

/** Whether every item of a list has a key of its own, so two versions of it can be compared item by item. */
const isComparable = (v: unknown): v is unknown[] => isKeyed(v) && new Set(v.map(keyOf)).size === v.length

/** Whether two values hold the same data, apart from what Takuri keeps up to date by itself. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (!isRecord(a) || !isRecord(b)) return false
  return keysOf(a, b).every((k) => KEPT_UP.has(k) || same(own(a, k), own(b, k)))
}

function compare(before: unknown, after: unknown): Change | undefined {
  if (Object.is(before, after)) return undefined
  if (isComparable(before) && isComparable(after)) return compareLists(before, after)
  if (isRecord(before) && isRecord(after)) {
    const keys: [string, Change][] = []
    for (const k of keysOf(before, after)) {
      const child = compare(own(before, k), own(after, k))
      if (child) keys.push([k, child])
    }
    return keys.length ? { kind: 'record', keys } : undefined
  }
  return same(before, after) ? undefined : { kind: 'value', before, after }
}

function compareLists(before: unknown[], after: unknown[]): Change | undefined {
  const wasKeys = before.map((item) => keyOf(item)!)
  const isKeys = after.map((item) => keyOf(item)!)
  const old = new Map(wasKeys.map((key, i) => [key, before[i]]))
  const kept = new Set<string>()
  const items: [string, Change][] = []
  const added: [string, Change][] = []
  after.forEach((item, index) => {
    const key = isKeys[index]
    if (!old.has(key)) {
      const place = { index, previous: isKeys[index - 1] }
      added.push([key, { kind: 'value', before: undefined, after: item, place }])
      return
    }
    kept.add(key)
    const child = compare(old.get(key), item)
    if (child) items.push([key, child])
  })
  before.forEach((item, index) => {
    const key = wasKeys[index]
    if (kept.has(key)) return
    const place = { index, previous: wasKeys[index - 1] }
    items.push([key, { kind: 'value', before: item, after: undefined, place }])
  })
  items.push(...added)
  const was = wasKeys.filter((key) => kept.has(key))
  const is = isKeys.filter((key) => kept.has(key))
  const order = was.some((key, i) => key !== is[i]) ? { before: was, after: is } : undefined
  return items.length || order ? { kind: 'list', items, order } : undefined
}

/** What differs between two versions of a story (or any part of one). */
export function diff(before: unknown, after: unknown): Change {
  return compare(before, after) ?? { kind: 'record', keys: [] }
}

/** Whether a change does no more than mark records as touched. */
export function changesNothing(change: Change): boolean {
  if (change.kind === 'record') return change.keys.every(([k, c]) => k === TOUCHED || changesNothing(c))
  if (change.kind === 'list') return !change.order && change.items.every(([, c]) => changesNothing(c))
  return false
}

const isNames = (v: unknown): v is string[] => Array.isArray(v) && v.every((item) => typeof item === 'string')

/** For each item of `a`, where it is in `b` along the longest sequence they share, or -1. */
function matches(a: string[], b: string[]) {
  // shared[i][j]: how much a from i and b from j have in common.
  const shared = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => 0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      shared[i][j] = a[i] === b[j] ? shared[i + 1][j + 1] + 1 : Math.max(shared[i + 1][j], shared[i][j + 1])
  const at = Array.from({ length: a.length }, () => -1)
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) at[i++] = j++
    else if (shared[i + 1][j] >= shared[i][j + 1]) i++
    else j++
  }
  return at
}

/** `current` with what turns `from` into `to` done to it, keeping whatever else has happened to it. */
function merge(current: string[], from: string[], to: string[]) {
  const stays = matches(from, to)
  const here = matches(from, current)
  const dropped = new Set(here.filter((at, i) => at >= 0 && stays[i] < 0))
  // New items go after the item of `current` that their neighbour in `to` is, or at the front.
  const added = new Map<number, string[]>()
  let after = -1
  to.forEach((item, j) => {
    const i = stays.indexOf(j)
    if (i < 0) added.set(after, [...(added.get(after) ?? []), item])
    else if (here[i] >= 0) after = here[i]
  })
  const kept = current.flatMap((item, at) => [...(dropped.has(at) ? [] : [item]), ...(added.get(at) ?? [])])
  return [...(added.get(-1) ?? []), ...kept]
}

/** One application of a change, in one direction. */
interface Run {
  from: 'before' | 'after'
  to: 'before' | 'after'
  force: boolean
  /** Records that must stay because something sits in them. */
  keep: Set<string>
  removed: Set<string>
  conflicts: Conflict[]
}

/** `current` with `change` applied; the same object when nothing in it had to change. */
function apply(current: unknown, change: Change, path: string[], run: Run): unknown {
  if (change.kind === 'value') return applyValue(current, change, path, run)
  if (change.kind === 'record' && isRecord(current)) return applyRecord(current, change, path, run)
  if (change.kind === 'list' && isKeyed(current)) return applyList(current, change, path, run)
  if (!changesNothing(change)) run.conflicts.push({ path, reason: 'gone' })
  return current
}

function applyValue(current: unknown, change: Extract<Change, { kind: 'value' }>, path: string[], run: Run): unknown {
  const from = change[run.from]
  const to = change[run.to]
  if (same(current, to)) return current
  if (path.at(-1) === TOUCHED) return current === from ? to : current
  if (to === undefined && change.place) {
    // An item about to be removed: not when it has gained text of the writer's, or holds other records.
    const item = current as Fields | string
    const reason =
      (item as Fields).body !== (from as Fields | undefined)?.body
        ? 'written'
        : run.keep.has((item as Fields).id as string)
          ? 'used'
          : undefined
    if (reason) {
      run.conflicts.push({ path, reason })
      return current
    }
  }
  if (same(current, from)) return to
  if (!run.force) {
    run.conflicts.push({ path, reason: 'changed' })
    return current
  }
  return isNames(current) && isNames(from) && isNames(to) ? merge(current, from, to) : to
}

function applyRecord(current: Fields, change: Extract<Change, { kind: 'record' }>, path: string[], run: Run) {
  let copy: Fields | undefined
  for (const [key, child] of change.keys) {
    const was = own(current, key)
    const is = apply(was, child, [...path, key], run)
    if (is === was) continue
    copy ??= { ...current }
    if (is === undefined) delete copy[key]
    else copy[key] = is
  }
  return copy ?? current
}

function applyList(current: unknown[], change: Extract<Change, { kind: 'list' }>, path: string[], run: Run) {
  let list = current
  const edit = () => (list === current ? (list = [...current]) : list)
  const returning: { item: unknown; place: Place }[] = []
  for (const [key, child] of change.items) {
    const at = list.findIndex((x) => keyOf(x) === key)
    const was = list[at]
    const is = apply(was, child, [...path, key], run)
    if (is === was) continue
    if (is === undefined) {
      edit().splice(at, 1)
      if (isRecord(was) && typeof was.id === 'string') run.removed.add(was.id)
    } else if (at >= 0) edit()[at] = is
    else returning.push({ item: is, place: (child as { place: Place }).place })
  }
  // Rearranged before items come back, so that each lands after the right neighbour.
  if (change.order) list = reorder(list, change.order, path, run)
  for (const { item, place } of returning) {
    // Back after the item it used to follow, or near its old position if that one is gone.
    const after = place.previous === undefined ? -1 : list.findIndex((x) => keyOf(x) === place.previous)
    edit().splice(after >= 0 ? after + 1 : Math.min(place.index, list.length), 0, item)
  }
  return list
}

/** `list` with the items that changed places back in their other order; items added since stay where they are. */
function reorder(list: unknown[], order: { before: string[]; after: string[] }, path: string[], run: Run) {
  const wanted = order[run.to]
  const moving = new Set(wanted)
  const present = list.filter((x) => moving.has(keyOf(x)!))
  const byKey = new Map(present.map((x) => [keyOf(x)!, x]))
  const inOrder = (keys: string[]) => keys.filter((k) => byKey.has(k)).every((k, i) => keyOf(present[i]) === k)
  if (inOrder(wanted)) return list
  // A key repeated since cannot say which of its items moved.
  if (byKey.size !== present.length || (!run.force && !inOrder(order[run.from]))) {
    run.conflicts.push({ path, reason: 'changed' })
    return list
  }
  const sorted = wanted.filter((k) => byKey.has(k))
  let next = 0
  return list.map((x) => (moving.has(keyOf(x)!) ? byKey.get(sorted[next++]) : x))
}

/** The ids among `ids` that some record still sits in or is tied to. */
function heldIds(value: unknown, ids: ReadonlySet<string>, held = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) heldIds(item, ids, held)
  else if (isRecord(value))
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string' && HOLDER_KEYS.includes(k) && ids.has(v)) held.add(v)
      else heldIds(v, ids, held)
    }
  return held
}

function applyWhole<T>(current: T, change: Change, from: Run['from'], force: boolean): Applied<T> {
  const keep = new Set<string>()
  for (;;) {
    const to = from === 'before' ? 'after' : 'before'
    const state: Run = { from, to, force, keep, removed: new Set(), conflicts: [] }
    const value = apply(current, change, [], state) as T
    const held = state.removed.size ? heldIds(value, state.removed) : undefined
    if (!held?.size) return { value, conflicts: state.conflicts }
    // Start again, this time leaving in place what others sit in.
    for (const id of held) keep.add(id)
  }
}

/**
 * Takes `change` back from `current`, leaving everything it did not touch. Parts changed since are left as they
 * are and reported, unless `force` is set.
 */
export function revert<T>(current: T, change: Change, { force = false } = {}): Applied<T> {
  return applyWhole(current, change, 'after', force)
}

/** Makes `change` again on `current`; parts changed since are left as they are and reported. */
export function reapply<T>(current: T, change: Change): Applied<T> {
  return applyWhole(current, change, 'before', false)
}

/**
 * One change for `prior` followed by the step from `current` to `next`, leaving out whatever others did between
 * the two. Undefined when they touched what `prior` did, so the two cannot be told apart as one.
 */
export function compose(prior: Change, current: unknown, next: unknown): Change | undefined {
  const base = revert(current, prior)
  return base.conflicts.length ? undefined : diff(base.value, next)
}
