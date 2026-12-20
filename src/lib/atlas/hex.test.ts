import { describe, expect, it } from 'vitest'
import {
  distance,
  fromKey,
  hexLine,
  hexToPixel,
  key,
  neighbor,
  neighbors,
  ownedEdge,
  pixelToHex,
  range,
  ring,
  toCell,
  toHex,
  type Hex,
  type Side,
} from './hex'
import { findPath, floodFill } from './path'

const origin: Hex = { q: 0, r: 0 }

describe('hex maths', () => {
  it('uses the six neighbour offsets', () => {
    const expected: Record<Side, Hex> = {
      e: { q: 1, r: 0 },
      ne: { q: 1, r: -1 },
      nw: { q: 0, r: -1 },
      w: { q: -1, r: 0 },
      sw: { q: -1, r: 1 },
      se: { q: 0, r: 1 },
    }
    for (const side of Object.keys(expected) as Side[]) expect(neighbor(origin, side)).toEqual(expected[side])
    expect(neighbors(origin)).toHaveLength(6)
  })

  it('round trips keys', () => {
    expect(key({ q: -3, r: 4 })).toBe('-3,4')
    expect(fromKey('-3,4')).toEqual({ q: -3, r: 4 })
  })

  it('measures distance', () => {
    expect(distance(origin, { q: 3, r: -1 })).toBe(3)
  })

  it('builds ranges and rings', () => {
    expect(range(origin, 1)).toHaveLength(7)
    expect(range(origin, 2)).toHaveLength(19)
    expect(ring(origin, 2)).toHaveLength(12)
    expect(ring(origin, 2).every((h) => distance(origin, h) === 2)).toBe(true)
  })

  it('draws a line of adjacent hexes', () => {
    const line = hexLine(origin, { q: 4, r: -2 })
    expect(line).toHaveLength(5)
    expect(line[0]).toEqual(origin)
    expect(line[4]).toEqual({ q: 4, r: -2 })
    for (let i = 1; i < line.length; i++) expect(distance(line[i - 1], line[i])).toBe(1)
  })

  it('draws a line of one hex when both ends are the same, and stays contiguous on a diagonal', () => {
    expect(hexLine({ q: 1, r: 1 }, { q: 1, r: 1 })).toEqual([{ q: 1, r: 1 }])
    const diagonal = hexLine({ q: -2, r: 3 }, { q: 2, r: -2 })
    for (let i = 1; i < diagonal.length; i++) expect(distance(diagonal[i - 1], diagonal[i])).toBe(1)
  })

  it('round trips offset cells including negative rows', () => {
    for (let i = 0; i < 200; i++) {
      const h = { q: (i % 20) - 10, r: Math.floor(i / 10) - 10 }
      expect(toHex(toCell(h))).toEqual(h)
    }
  })

  it('shifts odd rows right in offset coordinates', () => {
    expect(toCell({ q: 0, r: 1 })).toEqual({ col: 0, row: 1 })
    expect(toCell({ q: -1, r: 1 })).toEqual({ col: -1, row: 1 })
    expect(toHex({ col: 0, row: -1 })).toEqual({ q: 1, r: -1 })
  })

  it('round trips pixels', () => {
    for (const h of range({ q: 2, r: -3 }, 4)) expect(pixelToHex(hexToPixel(h, 40), 40)).toEqual(h)
  })

  it('assigns shared edges to one owner', () => {
    expect(ownedEdge({ q: 2, r: 1 }, 'w')).toEqual({ at: neighbor({ q: 2, r: 1 }, 'w'), side: 'e' })
    expect(ownedEdge(origin, 'sw')).toEqual({ at: { q: -1, r: 1 }, side: 'ne' })
    expect(ownedEdge(origin, 'se')).toEqual({ at: { q: 0, r: 1 }, side: 'nw' })
    expect(ownedEdge(origin, 'ne')).toEqual({ at: origin, side: 'ne' })
  })
})

describe('path', () => {
  it('flood fills up to the limit', () => {
    const all = floodFill(origin, () => true, 10)
    expect(all).toHaveLength(10)
    const bounded = floodFill(origin, (h) => distance(origin, h) <= 1, 100)
    expect(bounded).toHaveLength(7)
  })

  it('finds a path around walls', () => {
    const wall = new Set(['1,0', '1,-1'])
    const path = findPath(origin, { q: 2, r: 0 }, (h) => (wall.has(key(h)) ? null : 1))
    expect(path).not.toBeNull()
    expect(path![0]).toEqual(origin)
    expect(path![path!.length - 1]).toEqual({ q: 2, r: 0 })
    expect(path!.some((h) => wall.has(key(h)))).toBe(false)
  })

  it('returns null when walled in', () => {
    const blocked = new Set(neighbors(origin).map(key))
    expect(
      findPath(origin, { q: 5, r: 0 }, (h) => (blocked.has(key(h)) || distance(origin, h) > 8 ? null : 1)),
    ).toBeNull()
  })
})
