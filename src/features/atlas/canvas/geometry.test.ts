import { describe, expect, it } from 'vitest'
import { neighbor } from '../../../lib/atlas/hex'
import { newTileMap } from '../../../lib/atlas/tileMap'
import { corners, fitTransform, contentBox, HEX_SIZE, sideEnds } from './geometry'

describe('canvas geometry', () => {
  it('sizes hexes to the art so neighbours share a side', () => {
    const h = { q: 2, r: 3 }
    const [a, b] = sideEnds(h, 'e')
    const [c, d] = sideEnds(neighbor(h, 'e'), 'w')
    expect([c.x, c.y]).toEqual([expect.closeTo(b.x), expect.closeTo(b.y)])
    expect([d.x, d.y]).toEqual([expect.closeTo(a.x), expect.closeTo(a.y)])
    const xs = corners(h).map((p) => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(206)
    expect(HEX_SIZE * 2).toBeCloseTo(237.9, 0)
  })

  it('puts the north-east side on the shared edge with the north-east neighbour', () => {
    const h = { q: 0, r: 0 }
    const [a, b] = sideEnds(h, 'ne')
    const [c, d] = sideEnds(neighbor(h, 'ne'), 'sw')
    expect([c.x, c.y]).toEqual([expect.closeTo(b.x), expect.closeTo(b.y)])
    expect([d.x, d.y]).toEqual([expect.closeTo(a.x), expect.closeTo(a.y)])
  })

  it('fits an empty map around the origin and centres the box', () => {
    const box = contentBox(newTileMap('E'))
    const t = fitTransform(box, 1000, 600)
    expect(t.x + (box.x + box.w / 2) * t.k).toBeCloseTo(500)
    expect(t.y + (box.y + box.h / 2) * t.k).toBeCloseTo(300)
    expect(t.k).toBeLessThanOrEqual(1.2)
  })
})
