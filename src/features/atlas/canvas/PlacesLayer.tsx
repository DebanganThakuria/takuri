// Places: a soft pulsing ring in the location's colour with its name on a paper chip.

import { fromKey, hexToPixel } from '../../../lib/atlas/hex'
import type { Entity, TileMap } from '../../../lib/types'
import { HEX_SIZE, coords } from './geometry'

const CHIP_FONT = 22

/** Width of a chip for a name; the font's average glyph is about 0.58 em wide. */
const chipWidth = (text: string) => Math.ceil(text.length * CHIP_FONT * 0.58 + 22)

/** One ring and chip per marked place whose location still exists. */
export function PlacesLayer({ places, entities }: { places: TileMap['places']; entities: Entity[] }) {
  return (
    <g className="map-places">
      {places.map((p) => {
        const e = entities.find((x) => x.id === p.locationId)
        if (!e) return null
        const c = hexToPixel(fromKey(p.at), HEX_SIZE)
        const w = chipWidth(e.name)
        return (
          <g key={p.locationId} transform={`translate(${coords(c)})`} style={{ ['--c' as string]: e.color }}>
            <circle className="place-glow" r={64} />
            <circle className="place-ring" r={64} />
            <circle className="place-dot" r={10} />
            <g transform="translate(0 70)">
              <g className="place-chip">
                <rect x={-w / 2} y={-18} width={w} height={36} rx={18} />
                <text textAnchor="middle" dominantBaseline="central" y={1}>
                  {e.name}
                </text>
              </g>
            </g>
          </g>
        )
      })}
    </g>
  )
}
