import { describe, expect, it } from 'vitest'
import { cellKey } from './hex'
import { bounds, newTileMap } from './tileMap'

describe('tile map helpers', () => {
  it('starts a map empty, on the Paperhex set', () => {
    const m = newTileMap('Varrow')
    expect(m).toMatchObject({ kind: 'tiles', name: 'Varrow', tileset: 'paperhex', cells: {}, places: [], journeys: [] })
    expect(m.id).toMatch(/^map_/)
    expect(bounds(m)).toBeNull()
  })

  it('bounds the painted cells in column and row, unknown cells included', () => {
    const m = newTileMap('B')
    m.cells[cellKey(-2, 3)] = { terrain: 'snow' }
    m.cells[cellKey(4, -1)] = { feature: 'campfire' }
    m.unknown = { [cellKey(6, 5)]: { terrain: 'zz' } }
    expect(bounds(m)).toEqual({ min: { col: -2, row: -1 }, max: { col: 6, row: 5 } })
  })
})
