import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TILE, TILES, TILESET, tileByCode, tileById } from './tiles'

// Sorted by measuring each PNG: terrain art is opaque out to the hex edge, feature art is transparent there.
const TERRAIN = [
  // snow set
  'snow',
  'ice',
  'tundra-grass',
  'snowy-hills',
  'snowy-grassy-hills',
  // base, sea and desert sets
  'grass-1',
  'dirt-base',
  'sand-base',
  'grassy-hill-1',
  'sand-dune-1',
  'iron-mountain-1',
  'sea-waves-1',
  'whirlpool',
  'sharp-sea-rocks',
  'kraken-tentacle',
  'desert-island',
]
const FEATURE = [
  // snow set
  'snow-mountain-1',
  'snowy-pine-1',
  'frozen-lake',
  'ice-spire',
  'tundra-house',
  'campfire',
  // base, sea and desert sets
  'lake-1',
  'pine-1',
  'palm-1',
  'mountain-1',
  'desert-rock-1',
  'keep-1',
  'town-1',
  'cave-1',
  'desert-tent',
  'pillars',
  'pyramid',
  'statue-head',
]

describe('tile catalogue', () => {
  it('names the tile set', () => {
    expect(TILESET).toBe('paperhex')
  })

  it('has two-character codes, all unique', () => {
    for (const t of TILES) expect(t.code).toHaveLength(2)
    expect(new Set(TILES.map((t) => t.code)).size).toBe(TILES.length)
  })

  it('never uses the empty code', () => {
    for (const t of TILES) expect(t.code).not.toBe('..')
  })

  it('has unique ids', () => {
    expect(new Set(TILES.map((t) => t.id)).size).toBe(TILES.length)
  })

  it('points every tile at an imported art file', () => {
    for (const t of TILES) {
      expect(t.src).toMatch(/\.png/)
      expect(existsSync(resolve('src/assets/tiles/paperhex', `${t.id}.png`))).toBe(true)
    }
  })

  it('puts hex-filling art on the terrain layer and transparent art on the feature layer', () => {
    for (const id of TERRAIN) expect(tileById(id)?.layer).toBe('terrain')
    for (const id of FEATURE) expect(tileById(id)?.layer).toBe('feature')
    expect(TILES).toHaveLength(TERRAIN.length + FEATURE.length)
  })

  it('groups tiles for the palette', () => {
    expect(tileById('frozen-lake')?.group).toBe('water')
    expect(tileById('snowy-pine-1')?.group).toBe('forests-mountains')
    expect(tileById('campfire')?.group).toBe('buildings')
    expect(tileById('snow')?.group).toBe('terrain')
  })

  it('looks tiles up by code and id', () => {
    for (const t of TILES) {
      expect(tileByCode(t.code)).toBe(t)
      expect(tileById(t.id)).toBe(t)
    }
    expect(tileByCode('zz')).toBeUndefined()
    expect(tileById('nope')).toBeUndefined()
  })

  it('measures a pointy-top hex inside the tile', () => {
    expect(TILE.width).toBe(256)
    expect(TILE.offsetX + TILE.hexWidth).toBeLessThanOrEqual(TILE.width)
    expect(TILE.offsetY + TILE.hexHeight).toBeLessThanOrEqual(TILE.height)
    expect(TILE.hexHeight / TILE.hexWidth).toBeCloseTo(2 / Math.sqrt(3), 1)
  })
})
