import type { CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { newTileMap } from '../../lib/atlas/tileMap'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import type { ImageMap } from '../../lib/types'
import { Spot } from '../../components/Spot'
import { saveWanted } from './wanted'

/** An older image map, read only: the picture with its pins, and a way to start a tile map from it. */
export function LegacyMapView({ map }: { map: ImageMap }) {
  const entities = useStore((s) => s.project?.entities)
  const update = useStore((s) => s.update)

  const start = () => {
    const tiles = newTileMap(`${map.name} (tiles)`)
    const known = new Set(entities?.map((e) => e.id))
    const linked = map.pins.flatMap((pin) => (pin.locationId && known.has(pin.locationId) ? [pin.locationId] : []))
    saveWanted(tiles.id, {
      locations: [...new Set(linked)],
      labels: map.pins.filter((pin) => !pin.locationId || !known.has(pin.locationId)).map((pin) => pin.label),
    })
    update((d) => void d.maps.push(tiles))
    go('atlas', tiles.id)
  }

  return (
    <div className="legacy-map">
      <div className="legacy-note">
        <p className="grow">
          This map is a picture, so it is read only. Start a tile map to paint a new one; your pins come along as places
          to put on it. This map stays as it is.
        </p>
        <button className="btn btn-primary" onClick={start}>
          <Plus /> Start a tile map
        </button>
      </div>
      <div className="legacy-stage">
        {map.image ? (
          <div className="legacy-frame">
            <img src={map.image} alt={map.name} draggable={false} />
            {map.pins.map((pin) => {
              const loc = entities?.find((e) => e.id === pin.locationId)
              return (
                <div
                  key={pin.id}
                  className="pin"
                  style={
                    {
                      left: `${pin.x * 100}%`,
                      top: `${pin.y * 100}%`,
                      '--c': pin.color ?? loc?.color ?? '#E8875B',
                    } as CSSProperties
                  }
                >
                  <span className="pin-dot" />
                  <span className="pin-label">{loc?.name ?? pin.label}</span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="empty">
            <Spot kind="map" />
            <p>This map has no picture.</p>
          </div>
        )}
      </div>
    </div>
  )
}
