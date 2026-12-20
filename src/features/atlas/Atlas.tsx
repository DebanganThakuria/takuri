import { useEffect, useRef, useState } from 'react'
import { markPlace } from '../../lib/atlas/actions'
import type { Hex } from '../../lib/atlas/hex'
import { newTileMap } from '../../lib/atlas/tileMap'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { useMenu, usePrompt } from '../../components/ui'
import { mapMenuItems } from './mapMenu'
import { MapCanvas, type MapCanvasHandle } from './canvas/MapCanvas'
import { HexMenu } from './HexMenu'
import { JourneysPanel } from './JourneysPanel'
import { LegacyMapView } from './LegacyMapView'
import { TilePalette } from './TilePalette'
import { PlacesToPlace } from './PlacesToPlace'
import { AtlasToolbar, EmptyAtlas } from './AtlasToolbar'
import '../../styles/atlas.css'

/** The atlas screen: tabs for each map, map options, and the selected map. */
export function Atlas({ mapId }: { mapId?: string }) {
  const maps = useStore((s) => s.project!.maps)
  const update = useStore((s) => s.update)
  const map = maps.find((m) => m.id === mapId) ?? maps[0]
  const menu = useMenu()
  const prompt = usePrompt()
  const canvas = useRef<MapCanvasHandle>(null)
  const [brush, setBrush] = useState<string | null>(null)
  const [hexMenu, setHexMenu] = useState<{ at: Hex; anchor: DOMRect } | null>(null)
  const [placing, setPlacing] = useState<{ mapId: string; locationId: string } | null>(null)

  useEffect(() => {
    if (map && map.id !== mapId) go('atlas', map.id)
  }, [map, mapId])

  const createMap = async () => {
    const name = await prompt.ask('New map', `Map ${maps.length + 1}`)
    if (!name) return
    const m = newTileMap(name)
    update((d) => void d.maps.push(m))
    go('atlas', m.id)
  }

  const placingHere = placing && placing.mapId === map?.id ? placing.locationId : null

  return (
    <div className="atlas">
      <AtlasToolbar
        maps={maps}
        map={map}
        onFit={() => canvas.current?.fit()}
        onOptions={(anchor) => map && menu.openAt(anchor, mapMenuItems(map, prompt.ask))}
        onNewMap={createMap}
      />
      {map?.kind === 'tiles' ? (
        <div className="atlas-tiles" key={map.id}>
          <TilePalette
            brush={brush}
            onBrush={(b) => {
              setBrush(b)
              if (b) setPlacing(null)
            }}
          />
          <MapCanvas
            ref={canvas}
            map={map}
            brush={brush}
            onHexClick={(at, anchor) => {
              if (!placingHere) return setHexMenu({ at, anchor })
              markPlace(map.id, at, placingHere)
              setPlacing(null)
            }}
          />
          <aside className="atlas-panel panel col" style={{ gap: '1.2rem' }} aria-label="Journeys and places">
            <PlacesToPlace
              map={map}
              placing={placingHere}
              onPlacing={(locationId) => {
                setPlacing(locationId ? { mapId: map.id, locationId } : null)
                if (locationId) setBrush(null)
              }}
            />
            <JourneysPanel map={map} />
          </aside>
          {hexMenu && <HexMenu map={map} at={hexMenu.at} anchor={hexMenu.anchor} onClose={() => setHexMenu(null)} />}
        </div>
      ) : map ? (
        <LegacyMapView key={map.id} map={map} />
      ) : (
        <EmptyAtlas onNewMap={createMap} />
      )}
      {menu.node}
      {prompt.node}
    </div>
  )
}
