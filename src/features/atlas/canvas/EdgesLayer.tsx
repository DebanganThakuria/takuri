// Rivers and roads drawn along the shared side of two hexes.

import { fromKey } from '../../../lib/atlas/hex'
import type { MapEdge } from '../../../lib/types'
import { coords, sideEnds } from './geometry'

/** Rivers as blue ribbons and roads as dashed tracks, above the tiles. */
export function EdgesLayer({ edges }: { edges: MapEdge[] }) {
  return (
    <g className="map-edges" fill="none" strokeLinecap="round">
      {edges.map((e) => {
        const [a, b] = sideEnds(fromKey(e.at), e.side)
        const d = `M${coords(a)}L${coords(b)}`
        return (
          <g key={`${e.at}:${e.side}`}>
            {e.river && <path className="edge-river" d={d} />}
            {e.road && <path className="edge-road" d={d} />}
          </g>
        )
      })}
    </g>
  )
}
