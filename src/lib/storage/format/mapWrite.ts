// Writing a tile map as its Markdown file: front matter, then one readable grid per layer.

import YAML from 'yaml'
import { cellKey, type Cell } from '../../atlas/hex'
import { bounds } from '../../atlas/tileMap'
import { TILES, tileById, type TileLayer } from '../../atlas/tiles'
import type { TileCell, TileMap } from '../../types'
import { isEmpty } from './common'
import { EMPTY, LAYERS, MAX_SPAN, cellOf } from './mapShared'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/**
 * Two-letter codes for the tile ids a map uses. A catalogue tile keeps its own code unless the file holds a raw
 * unknown code that is the same; then it gets a generated one, so the unknown cells stay unknown on reload.
 */
function assignCodes(ids: string[], reserved: Set<string>): Map<string, string> {
  const taken = new Set([...TILES.map((t) => t.code), EMPTY, ...reserved])
  const codes = new Map<string, string>()
  for (const id of ids) {
    const known = tileById(id)
    if (known && !reserved.has(known.code)) codes.set(id, known.code)
  }
  for (const id of ids) {
    if (codes.has(id)) continue
    const letters = [...id.toLowerCase()].filter((c) => ALPHABET.includes(c))
    const guesses = letters.slice(1).map((c) => letters[0] + c)
    const pairs = [...ALPHABET].flatMap((a) => [...ALPHABET].map((b) => a + b))
    const code = [...guesses, ...pairs].find((c) => !taken.has(c))!
    taken.add(code)
    codes.set(id, code)
  }
  return codes
}

/** The area the grids cover, in odd-r columns and rows. */
interface GridBox {
  min: Cell
  max: Cell
}

/** A painted cell too far from the grids to be in them, as listed in the front matter. */
interface FarCell {
  at: [number, number]
  terrain?: string
  feature?: string
}

/** What one cell holds: its tile ids, and the codes of tiles Takuri does not know, kept as they were read. */
interface Painted {
  cell: TileCell
  raw: TileCell
}

/** The grid box: the painted area's box, cut to `MAX_SPAN` columns and rows from its top left corner. */
function gridBoxOf(m: TileMap): GridBox | null {
  const painted = bounds(m)
  if (!painted) return null
  return {
    min: painted.min,
    max: {
      col: Math.min(painted.max.col, painted.min.col + MAX_SPAN - 1),
      row: Math.min(painted.max.row, painted.min.row + MAX_SPAN - 1),
    },
  }
}

/** The front matter list of cells outside the grid box, so no painted cell is ever left out of a file. */
function overflowOf(painted: Map<string, Painted>, box: GridBox | null, codes: Map<string, string>) {
  const far: FarCell[] = []
  for (const [k, { cell, raw }] of painted) {
    const at = cellOf(k)
    if (box && at[0] <= box.max.col && at[1] <= box.max.row) continue
    const entry: FarCell = { at }
    for (const { layer } of LAYERS) {
      const code = codeAt(cell, raw, layer, codes)
      if (code) entry[layer] = code
    }
    if (entry.terrain || entry.feature) far.push(entry)
  }
  return far.toSorted((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])
}

/** The two-letter code of a cell's tile on one layer: the assigned code, else the raw unknown one, else undefined. */
const codeAt = (cell: TileCell, raw: TileCell, layer: TileLayer, codes: Map<string, string>) => {
  const id = cell[layer]
  return (id && codes.get(id)) || raw[layer]
}

/** The grid of one layer as text, one line per row; odd rows are indented by a space. */
function gridText(painted: Map<string, Painted>, layer: TileLayer, box: GridBox, codes: Map<string, string>) {
  const rows: string[] = []
  for (let row = box.min.row; row <= box.max.row; row++) {
    const codesInRow: string[] = []
    for (let col = box.min.col; col <= box.max.col; col++) {
      const at = painted.get(cellKey(col, row))
      codesInRow.push((at && codeAt(at.cell, at.raw, layer, codes)) || EMPTY)
    }
    rows.push((row & 1 ? ' ' : '') + codesInRow.join(' '))
  }
  return rows.join('\n')
}

/** The YAML front matter of a map file, without its `---` fences. Keys Takuri does not know are written back last. */
function frontMatterOf(m: TileMap, codes: Map<string, string>, box: GridBox | null, overflow: FarCell[]): string {
  const known = {
    id: m.id,
    name: m.name,
    tileset: m.tileset,
    origin: box ? [box.min.col, box.min.row] : undefined,
    legend: Object.fromEntries(
      [...codes].map(([id, code]) => [code, id]).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
    overflow,
    places: m.places.map((p) => ({ at: cellOf(p.at), location: p.locationId, ...p.rest })),
    edges: m.edges.map((e) => ({
      at: cellOf(e.at),
      side: e.side,
      ...(e.river ? { river: true } : {}),
      ...(e.road ? { road: true } : {}),
      ...e.rest,
    })),
    journeys: m.journeys.map((j) => ({ id: j.id, character: j.entityId, color: j.color, stops: j.stops, ...j.rest })),
    labels: m.labels.map((l) => ({ id: l.id, at: cellOf(l.at), text: l.text, ...l.rest })),
  }
  // A Map, so a kept key like `__proto__` stays an ordinary entry.
  const front = new Map(Object.entries(known).filter(([, v]) => !isEmpty(v)))
  for (const [k, v] of Object.entries(m.rest ?? {})) if (!front.has(k)) front.set(k, v)

  const doc = new YAML.Document(front)
  YAML.visit(doc, {
    Seq(_, node) {
      if (node.items.every((i) => YAML.isScalar(i))) node.flow = true
    },
  })
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd()
}

/** Serialise a tile map to the Markdown map file. No painted cell is dropped, however far apart they are. */
export function writeMapFile(m: TileMap): string {
  const unknown = m.unknown ?? {}
  const painted = new Map<string, Painted>()
  for (const k of new Set([...Object.keys(m.cells), ...Object.keys(unknown)]))
    painted.set(k, { cell: m.cells[k] ?? {}, raw: unknown[k] ?? {} })

  const usedIds = Object.values(m.cells).flatMap((c) => LAYERS.map(({ layer }) => c[layer]).filter((id) => !!id))
  const rawCodes = Object.values(unknown).flatMap((u) => [u.terrain, u.feature].filter((x): x is string => !!x))
  const codes = assignCodes([...new Set(usedIds as string[])], new Set(rawCodes))
  const box = gridBoxOf(m)

  let out = `---\n${frontMatterOf(m, codes, box, overflowOf(painted, box, codes))}\n---\n`
  const sections = m.extraSections ?? []
  for (const s of sections.filter((x) => !x.heading)) out += `\n${s.text}\n`
  if (box) for (const { layer, title } of LAYERS) out += `\n## ${title}\n\n${gridText(painted, layer, box, codes)}\n`
  for (const s of sections.filter((x) => x.heading)) out += `\n## ${s.heading}\n${s.text ? `\n${s.text}\n` : ''}`
  return out
}
