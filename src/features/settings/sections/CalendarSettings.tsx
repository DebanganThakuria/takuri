import { Plus, X } from 'lucide-react'
import { useStore } from '../../../lib/store'
import type { Era } from '../../../lib/types'
import { SWATCHES, uid } from '../../../lib/util'
import { Swatches, confirmAction } from '../../../components/ui'
import { Row } from '../controls'

/** The timeline's unit and its eras: colour, name and start. */
export function CalendarSettings() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  return (
    <section className="set-card panel">
      <h2>Calendar</h2>
      <p className="muted small set-intro">
        The timeline counts in your own units. Eras colour the top of the timeline.
      </p>
      <Row label="Time unit" hint="What one step on the timeline is called.">
        <input
          className="input"
          style={{ maxWidth: 200 }}
          value={p.calendar.unit}
          onChange={(e) => update((d) => void (d.calendar.unit = e.target.value), 'unit')}
        />
      </Row>
      <div className="label" style={{ marginTop: '0.8rem' }}>
        Eras
      </div>
      {p.calendar.eras
        .toSorted((a, b) => a.start - b.start)
        .map((era: Era) => (
          <div key={era.id} className="era-row">
            <Swatches
              value={era.color}
              colors={SWATCHES.slice(0, 6)}
              onChange={(c) => update((d) => void (d.calendar.eras.find((x) => x.id === era.id)!.color = c))}
            />
            <input
              className="input"
              value={era.name}
              onChange={(e) =>
                update(
                  (d) => void (d.calendar.eras.find((x) => x.id === era.id)!.name = e.target.value),
                  `era:${era.id}`,
                )
              }
              aria-label="Era name"
            />
            <label className="row small faint" style={{ gap: '0.3rem', whiteSpace: 'nowrap' }}>
              starts at
              <input
                className="input"
                type="number"
                style={{ width: 100 }}
                value={era.start}
                onChange={(e) =>
                  update(
                    (d) => void (d.calendar.eras.find((x) => x.id === era.id)!.start = Number(e.target.value)),
                    `eras:${era.id}`,
                  )
                }
                aria-label="Era start"
              />
            </label>
            <button
              className="icon-btn sm"
              aria-label="Remove era"
              onClick={async () => {
                if (
                  await confirmAction(`Remove the era “${era.name}”?`, {
                    message: 'Timeline events are not affected.',
                    confirmLabel: 'Remove era',
                  })
                )
                  update((d) => void (d.calendar.eras = d.calendar.eras.filter((x) => x.id !== era.id)))
              }}
            >
              <X />
            </button>
          </div>
        ))}
      <button
        className="btn btn-sm"
        onClick={() =>
          update(
            (d) =>
              void d.calendar.eras.push({
                id: uid('era'),
                name: 'New era',
                start: Math.max(0, ...d.calendar.eras.map((e) => e.start + 100)),
                color: SWATCHES[d.calendar.eras.length % SWATCHES.length],
              }),
          )
        }
      >
        <Plus /> Add era
      </button>
    </section>
  )
}
