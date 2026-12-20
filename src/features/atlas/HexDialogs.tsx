// The two pickers the hex menu opens as dialogs: swap a tile, or toggle a river or road on each side.

import { Spline } from 'lucide-react'
import { Modal } from '../../components/ui'
import { swapLayer, toggleEdge } from '../../lib/atlas/actions'
import { key, ownedEdge, type Hex, type Side } from '../../lib/atlas/hex'
import { TILES, type TileLayer } from '../../lib/atlas/tiles'
import type { EdgeKind, TileMap } from '../../lib/types'
import { TileButton } from './TilePalette'

const SIDES: { side: Side; label: string }[] = [
  { side: 'nw', label: 'North-west' },
  { side: 'ne', label: 'North-east' },
  { side: 'w', label: 'West' },
  { side: 'e', label: 'East' },
  { side: 'sw', label: 'South-west' },
  { side: 'se', label: 'South-east' },
]

/** Pick another tile for one layer of a hex. */
export function SwapTileDialog({
  map,
  at,
  layer,
  onClose,
}: {
  map: TileMap
  at: Hex
  layer: TileLayer
  onClose: () => void
}) {
  const current = map.cells[key(at)]?.[layer]
  return (
    <Modal title={`Swap ${layer}`} onClose={onClose} width={460}>
      <div className="pick-grid">
        {TILES.filter((t) => t.layer === layer).map((t) => (
          <TileButton
            key={t.id}
            tile={t}
            pressed={current === t.id}
            onClick={() => {
              swapLayer(map.id, at, t.id)
              onClose()
            }}
          />
        ))}
      </div>
    </Modal>
  )
}

/** Toggle a river or road on each of the six sides of a hex. */
export function EdgeSidesDialog({
  map,
  at,
  kind,
  onClose,
}: {
  map: TileMap
  at: Hex
  kind: EdgeKind
  onClose: () => void
}) {
  const hasEdge = (side: Side) => {
    const owned = ownedEdge(at, side)
    return !!map.edges.find((e) => e.at === key(owned.at) && e.side === owned.side)?.[kind]
  }
  return (
    <Modal
      title={kind === 'river' ? 'River on this side' : 'Road on this side'}
      onClose={onClose}
      width={380}
      footer={
        <button className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="side-grid">
        {SIDES.map(({ side, label }) => (
          <button
            key={side}
            className="btn"
            aria-pressed={hasEdge(side)}
            onClick={() => toggleEdge(map.id, at, side, kind)}
          >
            <Spline /> {label}
          </button>
        ))}
      </div>
    </Modal>
  )
}
