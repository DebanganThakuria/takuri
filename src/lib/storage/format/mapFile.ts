// Reading a tile map from its Markdown file: YAML front matter (legend, places, edges, journeys, labels, far
// cells) and two readable grids. On disk coordinates are column,row (odd-r offset); in memory they are axial "q,r".
// Nothing in a file is trusted: bad items are dropped with a warning, and what Takuri does not understand is kept.

import type { Cell } from '../../atlas/hex'
import { TILESET } from '../../atlas/tiles'
import type { TileMap } from '../../types'
import { parseFrontmatter, restOf, str } from './common'
import { readBody, readOverflow, tilePlacer } from './mapGrid'
import { readMapItems } from './mapItems'
import { COORD_LIMIT, safeCoord } from './mapShared'

export { writeMapFile } from './mapWrite'

/** The front matter keys Takuri reads; any other key is kept in `TileMap.rest`. */
const KNOWN_KEYS = ['id', 'name', 'tileset', 'origin', 'legend', 'overflow', 'places', 'edges', 'journeys', 'labels']

/** The legend as a code to tile id lookup. A Map, so a code like `__proto__` is only ever a key. */
function readLegend(value: unknown): Map<string, string> {
  const entries = value && typeof value === 'object' ? Object.entries(value) : []
  return new Map(entries.map(([code, id]) => [code, str(id)]))
}

/** The cell the grids start at: the `origin` pair, with any value that is not a safe whole number read as 0. */
function readOrigin(origin: unknown[], warnings: string[]): Cell {
  const part = (v: unknown) => {
    if (safeCoord(v)) return v
    warnings.push(`origin has a value that is not a whole number within +/-${COORD_LIMIT}, using 0`)
    return 0
  }
  return { col: part(origin[0]), row: part(origin[1]) }
}

/** Parse a map file. Problems become warnings with 1-based line numbers; it never throws. */
export function readMapFile(text: string): { map: TileMap; warnings: string[] } {
  const warnings: string[] = []
  const { data, body } = parseFrontmatter(text)
  if (!Object.keys(data).length) warnings.push('line 1: the front matter is missing or could not be read')

  const map: TileMap = {
    kind: 'tiles',
    id: str(data.id, 'map'),
    name: str(data.name, 'Map'),
    tileset: str(data.tileset, TILESET),
    cells: {},
    places: [],
    labels: [],
    edges: [],
    journeys: [],
  }
  const rest = restOf(data, KNOWN_KEYS)
  if (rest) map.rest = rest

  const place = tilePlacer(map, readLegend(data.legend), warnings)
  const origin = Array.isArray(data.origin) ? data.origin : null
  const start = origin ? readOrigin(origin, warnings) : { col: 0, row: 0 }
  readMapItems(data, map, warnings)
  readOverflow(data.overflow, place, warnings)
  const sections = readBody(text, body, start, !!origin, place, warnings)
  if (sections.length) map.extraSections = sections
  return { map, warnings }
}
