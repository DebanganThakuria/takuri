import { uid } from '../util'
import type { TileMap } from '../types'
import { fromKey, toCell, type Cell } from './hex'
import { TILESET } from './tiles'

/** A new, empty tile map on the Paperhex tile set. */
export function newTileMap(name: string): TileMap {
  return {
    kind: 'tiles',
    id: uid('map'),
    name,
    tileset: TILESET,
    cells: {},
    places: [],
    labels: [],
    edges: [],
    journeys: [],
  }
}

/** The smallest column and row box around every painted cell (unknown tiles included), or null when empty. */
export function bounds(m: TileMap): { min: Cell; max: Cell } | null {
  let min: Cell | null = null
  let max: Cell | null = null
  for (const k of [...Object.keys(m.cells), ...Object.keys(m.unknown ?? {})]) {
    const c = toCell(fromKey(k))
    min = min ? { col: Math.min(min.col, c.col), row: Math.min(min.row, c.row) } : c
    max = max ? { col: Math.max(max.col, c.col), row: Math.max(max.row, c.row) } : c
  }
  return min && max ? { min, max } : null
}

/** Remove a codex entry from a map: its markers, its stops in every journey, and journeys it travels. */
export function forgetEntity(m: TileMap, id: string): void {
  m.places = m.places.filter((p) => p.locationId !== id)
  m.journeys = m.journeys.filter((j) => j.entityId !== id)
  for (const j of m.journeys) j.stops = j.stops.filter((s) => s !== id)
}
