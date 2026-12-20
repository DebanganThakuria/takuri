// The tile map canvas: pan, zoom and paint a hex map in an svg.

import { Minus, Plus } from 'lucide-react'
import { useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { type Hex } from '../../../lib/atlas/hex'
import { tileById } from '../../../lib/atlas/tiles'
import { useStore } from '../../../lib/store'
import type { TileMap } from '../../../lib/types'
import { EdgesLayer } from './EdgesLayer'
import { contentBox, hexPoints } from './geometry'
import { GridLayer } from './GridLayer'
import { JourneysLayer } from './JourneysLayer'
import { LabelsLayer } from './LabelsLayer'
import { PlacesLayer } from './PlacesLayer'
import { TileDefs, TileLayerView, TileUse } from './TileLayerView'
import { useHexPointer } from './useHexPointer'
import { useZoom } from './useZoom'

/** The factor one press of a zoom button scales the view by. */
const ZOOM_STEP = 1.4
/** How see-through the preview of the brush tile is. */
const GHOST_OPACITY = 0.6

/** What the parent can ask of the canvas. */
export interface MapCanvasHandle {
  /** Frame the whole map in the view. */
  fit: () => void
}

/** A hex map you can pan, zoom and paint; with no brush a click on a hex reports it and where it is on screen. */
export function MapCanvas({
  map,
  brush,
  onHexClick,
  ref,
}: {
  map: TileMap
  brush: string | null
  onHexClick: (h: Hex, anchor: DOMRect) => void
  ref?: Ref<MapCanvasHandle>
}) {
  const svg = useRef<SVGSVGElement>(null)
  const world = useRef<SVGGElement>(null)
  const entities = useStore((s) => s.project?.entities)
  const content = useMemo(() => contentBox(map), [map])
  const { fit, zoomBy, panKey } = useZoom({ svg, world, mapId: map.id, brush: !!brush, content })
  const hover = useHexPointer({ svg, world, mapId: map.id, brush, panKey, onHexClick })
  useImperativeHandle(ref, () => ({ fit }), [fit])
  const ghost = brush ? tileById(brush) : undefined

  return (
    <div className={`map-canvas ${brush ? 'has-brush' : ''}`}>
      <svg ref={svg} role="application" aria-label={`${map.name} map. Pick a tile, then drag to paint.`}>
        <TileDefs />
        <g ref={world}>
          <GridLayer cells={map.cells} unknown={map.unknown} />
          <TileLayerView cells={map.cells} />
          <EdgesLayer edges={map.edges} />
          {hover && (
            <g className="map-hover" pointerEvents="none">
              {ghost && <TileUse id={ghost.id} hex={hover} opacity={GHOST_OPACITY} />}
              <polygon points={hexPoints(hover)} />
            </g>
          )}
          <JourneysLayer map={map} />
          <PlacesLayer places={map.places} entities={entities ?? []} />
          <LabelsLayer labels={map.labels} />
        </g>
      </svg>
      <div className="map-zoom" role="group" aria-label="Zoom">
        <button className="icon-btn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(ZOOM_STEP)}>
          <Plus />
        </button>
        <button className="icon-btn" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / ZOOM_STEP)}>
          <Minus />
        </button>
      </div>
    </div>
  )
}
