// Free text labels on hexes, drawn as lettering on the map with a paper halo.

import { fromKey, hexToPixel } from '../../../lib/atlas/hex'
import type { MapLabel } from '../../../lib/types'
import { HEX_SIZE, coords } from './geometry'

/** Labels stay a readable size at any zoom (the `--k` scale is set by the zoom handler). */
export function LabelsLayer({ labels }: { labels: MapLabel[] }) {
  return (
    <g className="map-labels">
      {labels.map((l) => {
        const c = hexToPixel(fromKey(l.at), HEX_SIZE)
        return (
          <g key={l.id} transform={`translate(${coords(c)})`}>
            <g className="map-label">
              <text textAnchor="middle" dominantBaseline="central">
                {l.text}
              </text>
            </g>
          </g>
        )
      })}
    </g>
  )
}
