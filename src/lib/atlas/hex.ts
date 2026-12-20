/** Axial hex coordinate (pointy-top layout). */
export interface Hex {
  q: number
  r: number
}

/** Odd-r offset coordinate: odd absolute rows shift right. */
export interface Cell {
  col: number
  row: number
}

/** One of the six hex sides, counter-clockwise from east. */
export type Side = 'e' | 'ne' | 'nw' | 'w' | 'sw' | 'se'

const SIDES: Side[] = ['e', 'ne', 'nw', 'w', 'sw', 'se']
const OFFSETS: Record<Side, Hex> = {
  e: { q: 1, r: 0 },
  ne: { q: 1, r: -1 },
  nw: { q: 0, r: -1 },
  w: { q: -1, r: 0 },
  sw: { q: -1, r: 1 },
  se: { q: 0, r: 1 },
}
const SQRT3 = Math.sqrt(3)

/** Stable string key "q,r" for maps and sets. */
export function key(h: Hex): string {
  return `${h.q},${h.r}`
}

/** Parse a key made by `key`. */
export function fromKey(k: string): Hex {
  const [q, r] = k.split(',').map(Number)
  return { q, r }
}

/** Convert axial to odd-r offset. */
export function toCell(h: Hex): Cell {
  return { col: h.q + (h.r - (h.r & 1)) / 2, row: h.r }
}

/** Convert odd-r offset to axial. */
export function toHex(c: Cell): Hex {
  return { q: c.col - (c.row - (c.row & 1)) / 2, r: c.row }
}

/** The axial key of the hex at an odd-r column and row. */
export function cellKey(col: number, row: number): string {
  return key(toHex({ col, row }))
}

/** The adjacent hex across the given side. */
export function neighbor(h: Hex, side: Side): Hex {
  const o = OFFSETS[side]
  return { q: h.q + o.q, r: h.r + o.r }
}

/** All six adjacent hexes, in side order e, ne, nw, w, sw, se. */
export function neighbors(h: Hex): Hex[] {
  return SIDES.map((s) => neighbor(h, s))
}

/** Number of steps between two hexes. */
export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q
  const dr = a.r - b.r
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

/** Every hex within `radius` steps of the center, center included. */
export function range(center: Hex, radius: number): Hex[] {
  const out: Hex[] = []
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
      out.push({ q: center.q + dq, r: center.r + dr })
    }
  }
  return out
}

/** The hexes exactly `radius` steps from the center. */
export function ring(center: Hex, radius: number): Hex[] {
  if (radius <= 0) return [{ ...center }]
  const out: Hex[] = []
  let h: Hex = { q: center.q + OFFSETS.sw.q * radius, r: center.r + OFFSETS.sw.r * radius }
  for (const side of SIDES) {
    for (let i = 0; i < radius; i++) {
      out.push(h)
      h = neighbor(h, side)
    }
  }
  return out
}

function round(q: number, r: number): Hex {
  const s = -q - r
  let rq = Math.round(q)
  let rr = Math.round(r)
  const rs = Math.round(s)
  const dq = Math.abs(rq - q)
  const dr = Math.abs(rr - r)
  const ds = Math.abs(rs - s)
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return { q: rq + 0, r: rr + 0 }
}

/** Hexes on the straight line from a to b, both ends included. */
export function hexLine(a: Hex, b: Hex): Hex[] {
  const n = distance(a, b)
  const out: Hex[] = []
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n
    // The tiny nudge keeps ties from landing on a cube-rounding boundary.
    out.push(round(a.q + (b.q - a.q) * t + 1e-6, a.r + (b.r - a.r) * t + 1e-6))
  }
  return out
}

/** Pixel center of a hex (pointy-top). */
export function hexToPixel(h: Hex, size: number): { x: number; y: number } {
  return { x: size * SQRT3 * (h.q + h.r / 2), y: size * 1.5 * h.r }
}

/** The hex containing a pixel (pointy-top, cube rounding). */
export function pixelToHex(p: { x: number; y: number }, size: number): Hex {
  return round(((SQRT3 / 3) * p.x - p.y / 3) / size, ((2 / 3) * p.y) / size)
}

/** Canonical owner of an edge: sides w, sw and se belong to the neighbour. */
export function ownedEdge(h: Hex, side: Side): { at: Hex; side: 'e' | 'ne' | 'nw' } {
  if (side === 'e' || side === 'ne' || side === 'nw') return { at: h, side }
  if (side === 'w') return { at: neighbor(h, 'w'), side: 'e' }
  if (side === 'sw') return { at: neighbor(h, 'sw'), side: 'ne' }
  return { at: neighbor(h, 'se'), side: 'nw' }
}
