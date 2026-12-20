// Choose which codex location a hex stands for, or make a new one.

import { Plus } from 'lucide-react'
import { addEntity } from '../../lib/actions'
import { Modal, usePrompt } from '../../components/ui'
import { useStore } from '../../lib/store'
import type { TileMap } from '../../lib/types'

/** Existing locations plus "New location…"; `onPick` gets the chosen location id. */
export function PlacePicker({
  map,
  onPick,
  onClose,
}: {
  map: TileMap
  onPick: (locationId: string) => void
  onClose: () => void
}) {
  const entities = useStore((s) => s.project?.entities)
  const locations = entities?.filter((e) => e.kind === 'location') ?? []
  const prompt = usePrompt()
  const marked = new Set(map.places.map((p) => p.locationId))

  const create = async () => {
    const name = await prompt.ask('New location')
    if (name) onPick(addEntity('location', name).id)
  }

  return (
    <Modal title="Mark as a place" onClose={onClose} width={420}>
      <div className="pick-list">
        <button className="pick-row" onClick={create}>
          <Plus /> New location…
        </button>
        {locations.map((l) => (
          <button key={l.id} className="pick-row" onClick={() => onPick(l.id)}>
            <span className="pin-mini" style={{ background: l.color }} />
            {l.name}
            {marked.has(l.id) && <small>on this map</small>}
          </button>
        ))}
      </div>
      {prompt.node}
    </Modal>
  )
}
