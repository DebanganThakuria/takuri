// Pieces the map file reader and writer share: the layers, the empty marker and safe coordinates.

import { cellKey, fromKey, toCell } from '../../atlas/hex'
import type { TileLayer } from '../../atlas/tiles'

/** Each tile layer with the title of its grid section. */
export const LAYERS: { layer: TileLayer; title: string }[] = [
  { layer: 'terrain', title: 'Terrain' },
  { layer: 'feature', title: 'Features' },
]
/** The code of an empty grid cell. */
export const EMPTY = '..'
/** Column and row numbers read from a file stay within plus or minus this. */
export const COORD_LIMIT = 100000
/** The widest and tallest grid a map file is written with, in cells. */
export const MAX_SPAN = 2000

/** Whether `n` is a whole number within the coordinate limit. */
export const safeCoord = (n: unknown): n is number => Number.isSafeInteger(n) && Math.abs(n as number) <= COORD_LIMIT

/** The column and row of an axial key. */
export function cellOf(k: string): [number, number] {
  const c = toCell(fromKey(k))
  return [c.col, c.row]
}

/** The axial key for an on-disk `[column, row]`, or null when it is not two safe whole numbers. */
export const keyOf = (v: unknown): string | null =>
  Array.isArray(v) && v.length === 2 && safeCoord(v[0]) && safeCoord(v[1]) ? cellKey(v[0], v[1]) : null
