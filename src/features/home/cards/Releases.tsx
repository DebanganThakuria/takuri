import type { CSSProperties } from 'react'
import { CalendarDays } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import { orderedChapters } from '../../../lib/actions'
import { today } from '../../../lib/util'
import type { Project } from '../../../lib/types'
import { STATUS_META } from '../../../lib/model'

/** Chapters overdue for release, then the next five scheduled. */
export function Releases({ p }: { p: Project }) {
  const list = orderedChapters(p)
    .filter((c) => c.releaseDate)
    .toSorted((a, b) => a.releaseDate!.localeCompare(b.releaseDate!))
  const t = today()
  const upcoming = list.filter((c) => c.releaseDate! >= t).slice(0, 5)
  const overdue = list.filter((c) => c.releaseDate! < t && c.status !== 'final')
  return (
    <section className="panel dash-card releases" style={{ '--i': 6 } as CSSProperties}>
      <h2 className="card-title">
        <CalendarDays size={16} /> Release schedule
      </h2>
      {upcoming.length === 0 && overdue.length === 0 && (
        <p className="muted small">
          Give chapters a release date in the editor’s details panel to plan your posting schedule.
        </p>
      )}
      {overdue.map((c) => (
        <a key={c.id} className="rel-row late" href={routeHref('write', c.id)}>
          <span className="rel-date">{fmtDate(c.releaseDate!)}</span>
          <span className="grow truncate">{c.title}</span>
          <span className="chip" style={{ color: 'var(--danger)' }}>
            due, {STATUS_META[c.status].label.toLowerCase()}
          </span>
        </a>
      ))}
      {upcoming.map((c) => (
        <a key={c.id} className="rel-row" href={routeHref('write', c.id)}>
          <span className="rel-date">{c.releaseDate === t ? 'Today' : fmtDate(c.releaseDate!)}</span>
          <span className="grow truncate">{c.title}</span>
          <span className="chip">
            <span className="dot" style={{ background: STATUS_META[c.status].color }} />
            {STATUS_META[c.status].label}
          </span>
        </a>
      ))}
    </section>
  )
}

function fmtDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
