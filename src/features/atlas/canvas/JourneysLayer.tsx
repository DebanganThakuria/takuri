// Journeys: dashed paths through the centres of the places a character visits.

import { fromKey, hexToPixel } from '../../../lib/atlas/hex'
import type { TileMap } from '../../../lib/types'
import { HEX_SIZE, coords } from './geometry'

/** One dashed path per journey with at least two stops on the map. */
export function JourneysLayer({ map }: { map: TileMap }) {
  const at = new Map(map.places.map((p) => [p.locationId, hexToPixel(fromKey(p.at), HEX_SIZE)]))
  return (
    <g className="map-journeys" fill="none">
      {map.journeys.map((j) => {
        const pts = j.stops.flatMap((s) => at.get(s) ?? [])
        if (pts.length < 2) return null
        const d = pts.map((p, i) => `${i ? 'L' : 'M'}${coords(p)}`).join('')
        return <path key={j.id} className="journey-line" d={d} stroke={j.color} />
      })}
    </g>
  )
}
