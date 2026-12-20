// Places still to put on a map: codex locations (and bare labels from an old image map) the writer means to place.

import { MapPin, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../../lib/store'
import type { TileMap } from '../../lib/types'
import { readWanted, saveWanted, type Wanted } from './wanted'

/** The list; choosing a location asks the map to place it on the next hex clicked. Escape lets go. */
export function PlacesToPlace({
  map,
  placing,
  onPlacing,
}: {
  map: TileMap
  placing: string | null
  onPlacing: (locationId: string | null) => void
}) {
  const entities = useStore((s) => s.project?.entities)
  const [wanted, setWanted] = useState(() => readWanted(map.id))
  const marked = new Set(map.places.map((p) => p.locationId))
  const locations = wanted.locations.flatMap((id) => {
    const e = entities?.find((x) => x.id === id)
    return e && !marked.has(id) ? [e] : []
  })

  useEffect(() => {
    if (!placing) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onPlacing(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placing, onPlacing])

  if (!locations.length && !wanted.labels.length) return null
  const drop = (next: Wanted) => {
    setWanted(next)
    saveWanted(map.id, next)
  }

  return (
    <section className="to-place" aria-label="Places to put on the map">
      <div className="section-title" style={{ margin: 0 }}>
        <MapPin size={14} /> Places to put on the map
      </div>
      {placing && <p className="faint small">Click a hex to place it. Esc to cancel.</p>}
      <div>
        {locations.map((l) => (
          <div key={l.id} className="pin-list-row">
            <span className="pin-mini" style={{ background: l.color }} />
            <button
              className="to-place-btn grow truncate"
              aria-pressed={placing === l.id}
              onClick={() => onPlacing(placing === l.id ? null : l.id)}
            >
              {l.name}
            </button>
          </div>
        ))}
        {wanted.labels.map((label) => (
          <div key={label} className="pin-list-row">
            <span className="pin-mini" />
            <span className="grow truncate">{label}</span>
            <span className="faint tiny">not in codex</span>
            <button
              className="icon-btn sm"
              aria-label={`Dismiss ${label}`}
              onClick={() => drop({ ...wanted, labels: wanted.labels.filter((x) => x !== label) })}
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
