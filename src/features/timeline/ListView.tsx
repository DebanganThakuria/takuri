import type { CSSProperties } from 'react'
import type { Project, TimelineEvent } from '../../lib/types'
import { formatTime } from '../../lib/files'
import { eraAt } from './layout'

/** Events in chronological order, grouped under era headings. */
export function ListView({
  p,
  events,
  sel,
  setSel,
}: {
  p: Project
  events: TimelineEvent[]
  sel: string | null
  setSel: (id: string) => void
}) {
  const sorted = events.toSorted((a, b) => a.start - b.start)
  return (
    <div className="tl-list">
      {sorted.length === 0 && <div className="empty">No events yet.</div>}
      {sorted.map((ev, i) => {
        const lane = p.lanes.find((l) => l.id === ev.laneId)
        const era = eraAt(p, ev.start)
        const prevEra = i > 0 ? eraAt(p, sorted[i - 1].start) : undefined
        const head =
          era && era.name !== prevEra?.name ? (
            <h3 className="tl-list-era" style={{ color: era.color }}>
              {era.name}
            </h3>
          ) : null
        return (
          <div key={ev.id}>
            {head}
            <button
              className={`tl-list-row ${sel === ev.id ? 'sel' : ''}`}
              onClick={() => setSel(ev.id)}
              style={{ '--c': ev.color ?? lane?.color } as CSSProperties}
            >
              <span className="tl-list-time">
                {p.calendar.unit} {formatTime(ev.start)}
                {ev.end !== undefined && `–${formatTime(ev.end)}`}
              </span>
              <span className="tl-list-dot" />
              <span className="grow">
                <strong>{ev.title}</strong>
                {ev.summary && <span className="muted small block">{ev.summary}</span>}
              </span>
              <span className="chip">{lane?.name}</span>
            </button>
          </div>
        )
      })}
    </div>
  )
}
