import type { CSSProperties } from 'react'
import { Route, Trash, X } from 'lucide-react'
import { addJourney, addJourneyStop, deleteJourney, removeJourneyStop } from '../../lib/atlas/actions'
import { useStore } from '../../lib/store'
import type { TileMap } from '../../lib/types'
import { plural } from '../../lib/util'
import { Avatar, confirmAction } from '../../components/ui'

/** Journeys on a tile map: each character's route through the marked places, with stops added from a list. */
export function JourneysPanel({ map }: { map: TileMap }) {
  const entities = useStore((s) => s.project?.entities) ?? []
  const nameOf = (id: string) => entities.find((e) => e.id === id)?.name ?? '?'
  const characters = entities.filter((e) => e.kind === 'character')
  const marked = map.places.map((p) => ({ id: p.locationId, name: nameOf(p.locationId) }))

  return (
    <section className="col" style={{ gap: '0.8rem' }} aria-label="Journeys">
      <div className="section-title" style={{ margin: 0 }}>
        <Route size={14} /> Journeys
      </div>
      <p className="faint small">Mark places on the map, then add them as stops. Each journey is drawn as a path.</p>
      {map.journeys.map((j) => {
        const who = entities.find((e) => e.id === j.entityId)
        return (
          <div key={j.id} className="journey" style={{ '--c': j.color } as CSSProperties}>
            <div className="row">
              {who && <Avatar entity={who} size={26} radius={8} />}
              <strong className="grow truncate">{who?.name ?? 'Someone'}</strong>
              <button
                className="icon-btn sm"
                title="Delete journey"
                aria-label={`Delete ${who?.name ?? 'this'} journey`}
                onClick={async () => {
                  if (
                    await confirmAction(`Delete ${who?.name ?? 'this'} journey?`, {
                      message: 'The places stay on the map.',
                      confirmLabel: 'Delete journey',
                    })
                  )
                    deleteJourney(map.id, j.id)
                }}
              >
                <Trash />
              </button>
            </div>
            <ol className="stops">
              {j.stops.map((id, i) => (
                <li key={i}>
                  <span className="grow">{nameOf(id)}</span>
                  <button aria-label={`Remove stop ${nameOf(id)}`} onClick={() => removeJourneyStop(map.id, j.id, i)}>
                    <X size={12} />
                  </button>
                </li>
              ))}
              {j.stops.length === 0 && <li className="faint">No stops yet.</li>}
            </ol>
            {marked.length > 0 && (
              <select
                className="select"
                value=""
                aria-label={`Add a stop to ${who?.name ?? 'this'} journey`}
                onChange={(e) => e.target.value && addJourneyStop(map.id, j.id, e.target.value)}
              >
                <option value="">+ Add a stop…</option>
                {marked.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <div className="faint tiny">{plural(j.stops.length, 'stop')}</div>
          </div>
        )
      })}
      {characters.length > 0 ? (
        <select
          className="select"
          value=""
          onChange={(e) => e.target.value && addJourney(map.id, e.target.value)}
          aria-label="Start a journey"
        >
          <option value="">+ Start a journey for…</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      ) : (
        <p className="muted small">Add characters in the codex to trace their journeys.</p>
      )}
    </section>
  )
}
