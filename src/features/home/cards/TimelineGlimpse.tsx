import { useMemo, type CSSProperties } from 'react'
import { ChartGantt } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import { formatTime } from '../../../lib/files'
import type { Project } from '../../../lib/types'
import { stagger } from '../stagger'

/** The latest events on the timeline, with their era and lane. */
export function TimelineGlimpse({ p }: { p: Project }) {
  const events = useMemo(() => p.events.toSorted((a, b) => a.start - b.start).slice(-7), [p.events])
  if (!events.length) return null
  const eraAt = (t: number) => {
    let cur
    for (const e of p.calendar.eras.toSorted((a, b) => a.start - b.start)) if (e.start <= t) cur = e
    return cur
  }
  return (
    <section className="panel dash-card glimpse" style={stagger(10)}>
      <h2 className="card-title">
        <ChartGantt size={16} /> Latest on the timeline
        <a className="card-link" href={routeHref('timeline')}>
          Open timeline
        </a>
      </h2>
      <div className="glimpse-track">
        {events.map((ev) => {
          const lane = p.lanes.find((l) => l.id === ev.laneId)
          const era = eraAt(ev.start)
          return (
            <a
              key={ev.id}
              className="glimpse-ev"
              href={routeHref('timeline')}
              style={{ '--c': ev.color ?? lane?.color ?? 'var(--accent)' } as CSSProperties}
            >
              <span className="glimpse-dot" />
              <span className="glimpse-time faint tiny">
                {p.calendar.unit} {formatTime(ev.start)}
                {era ? ` · ${era.name}` : ''}
              </span>
              <span className="glimpse-title">{ev.title}</span>
              {lane && <span className="faint tiny truncate">{lane.name}</span>}
            </a>
          )
        })}
      </div>
    </section>
  )
}
