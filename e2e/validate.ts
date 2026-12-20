import type { Project } from '../src/lib/types'

const KINDS = ['character', 'location', 'item', 'faction', 'lore']
const STATUSES = ['idea', 'outline', 'draft', 'revised', 'final']
const CELL_KEY = /^-?\d+,-?\d+$/

const isString = (v: unknown) => typeof v === 'string'
const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** Collects what is wrong with a story, as short sentences naming the record. */
class Check {
  readonly problems: string[] = []

  /** Notes a problem unless `ok`. */
  that(ok: boolean, what: string) {
    if (!ok) this.problems.push(what)
  }

  /** Every item has a string id that no earlier item (in this or any list sharing `seen`) used. */
  ids(items: { id?: unknown }[], what: string, seen: Set<string>) {
    for (const item of items) {
      const ok = isString(item.id) && !!item.id && !seen.has(item.id as string)
      this.that(ok, `${what} has a missing or repeated id: ${String(item.id)}`)
      if (isString(item.id)) seen.add(item.id as string)
    }
  }
}

/** Whether the story is well formed: every chapter, entry, card, event, map and cell has the fields the app relies on. */
export function validateProject(p: Project): string[] {
  const c = new Check()
  c.that(isString(p.id) && !!p.id && isString(p.title), 'story has no id or title')
  const seen = new Set<string>()
  for (const [what, items] of [
    ['volume', p.volumes],
    ['chapter', p.chapters],
    ['entry', p.entities],
    ['board', p.boards],
    ['lane', p.lanes],
    ['event', p.events],
    ['map', p.maps],
    ['arc', p.arcs],
    ['plant', p.plants],
    ['power system', p.powerSystems],
  ] as const)
    c.ids(items, what, seen)

  for (const ch of p.chapters) {
    c.that(isString(ch.title) && isString(ch.body) && isString(ch.synopsis), `chapter ${ch.id} has a bad title or body`)
    c.that(
      p.volumes.some((v) => v.id === ch.volumeId),
      `chapter ${ch.id} is in a volume that does not exist`,
    )
    c.that(isNumber(ch.order) && STATUSES.includes(ch.status), `chapter ${ch.id} has a bad order or status`)
    c.that(Array.isArray(ch.snapshots), `chapter ${ch.id} has no snapshot list`)
  }
  for (const e of p.entities) {
    c.that(KINDS.includes(e.kind) && isString(e.name) && !!e.name, `entry ${e.id} has a bad kind or name`)
    c.that(Array.isArray(e.aliases) && Array.isArray(e.tags) && Array.isArray(e.fields), `entry ${e.id} has bad lists`)
    c.that(isString(e.body) && isString(e.summary), `entry ${e.id} has a bad body or summary`)
  }
  for (const b of p.boards) {
    const cards = new Set(b.cards.map((card) => card.id))
    for (const card of b.cards)
      c.that(isNumber(card.x) && isNumber(card.y) && isString(card.ref?.type), `card ${card.id} is malformed`)
    for (const t of b.threads) c.that(cards.has(t.from) && cards.has(t.to), `thread ${t.id} joins a missing card`)
  }
  for (const ev of p.events) {
    c.that(isString(ev.title) && isNumber(ev.start), `event ${ev.id} has a bad title or start`)
    c.that(
      p.lanes.some((l) => l.id === ev.laneId),
      `event ${ev.id} is in a lane that does not exist`,
    )
  }
  for (const m of p.maps) {
    c.that(isString(m.name), `map ${m.id} has no name`)
    if (m.kind !== 'tiles') continue
    for (const [key, cell] of Object.entries(m.cells)) {
      c.that(CELL_KEY.test(key), `map ${m.id} has a cell at "${key}"`)
      c.that(
        !!cell &&
          (cell.terrain === undefined || isString(cell.terrain)) &&
          (cell.feature === undefined || isString(cell.feature)),
        `map ${m.id} cell ${key} is malformed`,
      )
    }
    for (const place of m.places) c.that(CELL_KEY.test(place.at), `map ${m.id} has a place at "${place.at}"`)
  }
  return c.problems
}
