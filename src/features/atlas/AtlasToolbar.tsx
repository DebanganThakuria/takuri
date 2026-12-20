// The atlas screen's top bar and its empty state: map tabs, fit, map options and new map.

import { Ellipsis, Maximize, Plus } from 'lucide-react'
import { GuideButton } from '../../components/guide/GuideButton'
import { Spot } from '../../components/Spot'
import { routeHref } from '../../lib/router'
import type { WorldMap } from '../../lib/types'

/** A tab for each map, then Fit map (tile maps only), map options and New map. */
export function AtlasToolbar({
  maps,
  map,
  onFit,
  onOptions,
  onNewMap,
}: {
  maps: WorldMap[]
  map: WorldMap | undefined
  onFit: () => void
  onOptions: (anchor: HTMLElement) => void
  onNewMap: () => void
}) {
  return (
    <div className="toolbar">
      <h1 className="display" style={{ fontSize: '1.3rem' }}>
        Atlas
      </h1>
      <GuideButton id="atlas" />
      <div className="atlas-tabs">
        {maps.map((m) => (
          <a key={m.id} href={routeHref('atlas', m.id)} className={`atlas-tab ${m.id === map?.id ? 'on' : ''}`}>
            {m.name}
          </a>
        ))}
      </div>
      <span className="spacer" />
      {map?.kind === 'tiles' && (
        <button className="btn btn-ghost" onClick={onFit}>
          <Maximize /> Fit map
        </button>
      )}
      {map && (
        <button
          className="icon-btn"
          title="Map options"
          aria-haspopup="menu"
          onClick={(e) => onOptions(e.currentTarget)}
        >
          <Ellipsis />
        </button>
      )}
      <button className="btn btn-primary" onClick={onNewMap}>
        <Plus /> New map
      </button>
    </div>
  )
}

/** What the atlas shows before the story has a map. */
export function EmptyAtlas({ onNewMap }: { onNewMap: () => void }) {
  return (
    <div className="empty" style={{ flex: 1 }}>
      <Spot kind="map" />
      <h3>Draw your world</h3>
      <p>Paint a map from hex tiles: grassland, forests, mountains and seas. Mark places and trace journeys.</p>
      <button className="btn btn-primary" onClick={onNewMap}>
        <Plus /> New map
      </button>
    </div>
  )
}
