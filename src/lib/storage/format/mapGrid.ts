// The body of a map file: the readable grids, plus the cells beyond the grid window that the front matter lists.
// Both put tile codes on the map the same way: a code in the legend becomes a tile id, any other code is kept as it is.

import { cellKey, type Cell } from '../../atlas/hex'
import type { TileMap } from '../../types'
import type { TileLayer } from '../../atlas/tiles'
import { objects, str } from './common'
import { COORD_LIMIT, EMPTY, LAYERS, keyOf, safeCoord } from './mapShared'

/** Puts a tile code on a map cell: `(axial key, layer, code, source for warnings)`. */
type PlaceTile = (at: string, layer: TileLayer, code: string, where: string) => void

/** A `PlaceTile` for one map: a code in the legend becomes its tile id, any other code is kept and reported once. */
export function tilePlacer(map: TileMap, legend: ReadonlyMap<string, string>, warnings: string[]): PlaceTile {
  const reported = new Set<string>()
  return (at, layer, code, where) => {
    const id = legend.get(code)
    if (id) {
      ;(map.cells[at] ??= {})[layer] = id
      return
    }
    ;((map.unknown ??= {})[at] ??= {})[layer] = code
    if (reported.has(code)) return
    reported.add(code)
    warnings.push(`${where}: tile code "${code}" is not in the legend, kept as it is`)
  }
}

/** Read the `overflow` list: cells too far from the grid window to be in the grids. */
export function readOverflow(value: unknown, place: PlaceTile, warnings: string[]): void {
  for (const [i, item] of objects(value, 'overflow', warnings).entries()) {
    const at = keyOf(item.at)
    if (!at) {
      warnings.push('A far cell has no valid position and was ignored')
      continue
    }
    for (const { layer } of LAYERS) {
      const code = str(item[layer])
      if (code) place(at, layer, code, `overflow item ${i}`)
    }
  }
}

/**
 * Read the Markdown below the front matter. The `## Terrain` and `## Features` sections are grids that start at
 * `start`; every other section is returned to be kept as it is. Line numbers in warnings count from the file's top.
 */
export function readBody(
  text: string,
  body: string,
  start: Cell,
  hasOrigin: boolean,
  place: PlaceTile,
  warnings: string[],
): { heading: string; text: string }[] {
  const firstLine = text.slice(0, text.length - body.length).split('\n').length
  const sections: { heading: string; lines: string[] }[] = [{ heading: '', lines: [] }]
  let layer: TileLayer | null = null
  let row = 0
  let width = 0
  let reportedFar = false
  if (!hasOrigin && body.includes('## ')) warnings.push('line 1: no origin given, starting the grids at 0,0')

  for (const [i, raw] of body.split('\n').entries()) {
    const lineNo = firstLine + i
    const line = raw.replace(/\r$/, '')
    const heading = line.match(/^##\s+(.*?)\s*$/)
    if (heading) {
      layer = LAYERS.find((l) => l.title.toLowerCase() === heading[1].toLowerCase())?.layer ?? null
      row = 0
      if (!layer) sections.push({ heading: heading[1], lines: [] })
      continue
    }
    if (!layer) {
      sections[sections.length - 1].lines.push(line)
      continue
    }
    if (!line.trim()) continue

    if (line.includes('\t')) warnings.push(`line ${lineNo}: tab characters in a grid row, read as spaces`)
    const r = start.row + row++
    const wantedIndent = r & 1
    const indent = line.replace(/\t/g, ' ').match(/^ */)![0].length
    if (indent !== wantedIndent)
      warnings.push(`line ${lineNo}: row ${r} should be indented by ${wantedIndent} space, found ${indent}`)
    const tokens = line.trim().split(/\s+/)
    if (!width) width = tokens.length
    if (tokens.length !== width) warnings.push(`line ${lineNo}: row has ${tokens.length} cells, expected ${width}`)

    for (const [c, code] of tokens.entries()) {
      if (code === EMPTY) continue
      if (code.length !== 2) {
        warnings.push(`line ${lineNo}: "${code}" is not a two-character code and was ignored`)
      } else if (!safeCoord(start.col + c) || !safeCoord(r)) {
        if (!reportedFar) warnings.push(`line ${lineNo}: cells beyond +/-${COORD_LIMIT} were ignored`)
        reportedFar = true
      } else {
        place(cellKey(start.col + c, r), layer, code, `line ${lineNo}`)
      }
    }
  }
  return sections
    .map((s) => ({ heading: s.heading, text: s.lines.join('\n').replace(/^\n+|\n+$/g, '') }))
    .filter((s) => s.heading || s.text)
}
