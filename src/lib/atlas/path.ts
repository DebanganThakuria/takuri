import { distance, key, neighbors, type Hex } from './hex'

/** Safety cap on A* expansions so an unreachable target on an open map terminates. */
const MAX_EXPANSIONS = 20000

/** Breadth-first fill from start over hexes where `inside` holds, capped at `limit` hexes. */
export function floodFill(start: Hex, inside: (h: Hex) => boolean, limit: number): Hex[] {
  if (limit <= 0 || !inside(start)) return []
  const seen = new Set([key(start)])
  const out: Hex[] = []
  const queue: Hex[] = [start]
  for (let i = 0; i < queue.length && out.length < limit; i++) {
    const h = queue[i]
    out.push(h)
    for (const n of neighbors(h)) {
      const k = key(n)
      if (seen.has(k) || !inside(n)) continue
      seen.add(k)
      queue.push(n)
    }
  }
  return out
}

/** A* path from a to b inclusive; `cost` returns the cost to enter a hex or null if impassable. */
export function findPath(a: Hex, b: Hex, cost: (h: Hex) => number | null): Hex[] | null {
  const open: { h: Hex; f: number }[] = [{ h: a, f: distance(a, b) }]
  const g = new Map([[key(a), 0]])
  const from = new Map<string, Hex>()
  const closed = new Set<string>()
  for (let steps = 0; open.length > 0 && steps < MAX_EXPANSIONS; steps++) {
    let best = 0
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i
    const cur = open.splice(best, 1)[0].h
    const ck = key(cur)
    if (closed.has(ck)) continue
    closed.add(ck)
    if (cur.q === b.q && cur.r === b.r) {
      const path = [cur]
      for (let k = from.get(ck); k; k = from.get(key(k))) path.unshift(k)
      return path
    }
    for (const n of neighbors(cur)) {
      const c = cost(n)
      if (c === null) continue
      const nk = key(n)
      const ng = (g.get(ck) ?? 0) + c
      if (ng >= (g.get(nk) ?? Infinity)) continue
      g.set(nk, ng)
      from.set(nk, cur)
      open.push({ h: n, f: ng + distance(n, b) })
    }
  }
  return null
}
