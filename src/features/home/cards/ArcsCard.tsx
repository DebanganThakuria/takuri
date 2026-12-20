import type { CSSProperties } from 'react'
import { Spline } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import type { Project } from '../../../lib/types'
import { stagger } from '../stagger'

/** Each story arc's progress through its beats, and the next beat. */
export function ArcsCard({ p }: { p: Project }) {
  return (
    <section className="panel dash-card arcs" style={stagger(8)}>
      <h2 className="card-title">
        <Spline size={16} /> Story arcs
        <a className="card-link" href={routeHref('plot', 'arcs')}>
          Open plot
        </a>
      </h2>
      {p.arcs.length === 0 && <p className="muted small">Arcs track storylines across chapters. Add one in Plot.</p>}
      {p.arcs.map((a) => {
        const done = a.beats.filter((b) => b.done).length
        const next = a.beats.find((b) => !b.done)
        return (
          <div key={a.id} className="arc-row" style={{ '--c': a.color } as CSSProperties}>
            <div className="arc-row-head">
              <span className="arc-dot" />
              <strong className="truncate grow">{a.name}</strong>
              <span className="faint small">
                {done}/{a.beats.length}
              </span>
            </div>
            <div className="mini-track arc-track">
              <span style={{ width: `${a.beats.length ? (done / a.beats.length) * 100 : 0}%` }} />
            </div>
            {next && <div className="faint tiny truncate">Next: {next.title}</div>}
          </div>
        )
      })}
    </section>
  )
}
