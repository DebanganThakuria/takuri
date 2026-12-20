// Painted tiles, grouped into chunks so a stroke redraws one chunk and pan and zoom redraw none.

import { memo, useMemo } from 'react'
import { fromKey, toCell, type Hex } from '../../../lib/atlas/hex'
import { TILE, TILES, TILE_LAYERS, tileById, type TileLayer } from '../../../lib/atlas/tiles'
import type { TileCell } from '../../../lib/types'
import { CHUNK, tileOrigin } from './geometry'

interface Entry {
  k: string
  hex: Hex
  cell: TileCell
}

/** One image per tile, declared once so each placed tile is a cheap `<use>` (no symbol viewport to resolve). */
export function TileDefs() {
  return (
    <defs>
      {TILES.map((t) => (
        <image key={t.id} id={`tile-${t.id}`} href={t.src} width={TILE.width} height={TILE.height} />
      ))}
    </defs>
  )
}

/** A tile placed over hex `h`. */
export function TileUse({ id, hex, opacity }: { id: string; hex: Hex; opacity?: number }) {
  const o = tileOrigin(hex)
  return <use href={`#tile-${id}`} x={o.x} y={o.y} opacity={opacity} />
}

const sameEntries = (a: Entry[], b: Entry[]) =>
  a.length === b.length && a.every((e, i) => e.k === b[i].k && e.cell === b[i].cell)

const Chunk = memo(
  function Chunk({ entries, layer }: { entries: Entry[]; layer: TileLayer }) {
    return (
      <g>
        {entries.map((e) => {
          const id = e.cell[layer]
          return id && tileById(id) ? <TileUse key={e.k} id={id} hex={e.hex} /> : null
        })}
      </g>
    )
  },
  (a, b) => a.layer === b.layer && (a.entries === b.entries || sameEntries(a.entries, b.entries)),
)

/** Terrain first, then features on top, each as memoised 16 by 16 hex chunks drawn top to bottom. */
export function TileLayerView({ cells }: { cells: Record<string, TileCell> }) {
  const chunks = useMemo(() => {
    const by = new Map<string, { cr: number; cc: number; entries: Entry[] }>()
    for (const [k, cell] of Object.entries(cells)) {
      const hex = fromKey(k)
      const c = toCell(hex)
      const cc = Math.floor(c.col / CHUNK)
      const cr = Math.floor(c.row / CHUNK)
      const id = `${cc},${cr}`
      let chunk = by.get(id)
      if (!chunk) by.set(id, (chunk = { cr, cc, entries: [] }))
      chunk.entries.push({ k, hex, cell })
    }
    const list = [...by.entries()].map(([id, c]) => ({
      id,
      cr: c.cr,
      cc: c.cc,
      entries: c.entries.toSorted((a, b) => a.hex.r - b.hex.r || a.hex.q - b.hex.q),
    }))
    return list.toSorted((a, b) => a.cr - b.cr || a.cc - b.cc)
  }, [cells])
  return (
    <>
      {TILE_LAYERS.map((layer) => (
        <g key={layer} className={`layer-${layer}`}>
          {chunks.map((c) => (
            <Chunk key={c.id} entries={c.entries} layer={layer} />
          ))}
        </g>
      ))}
    </>
  )
}
