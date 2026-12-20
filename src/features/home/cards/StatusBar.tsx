import type { ChapterStatus, Project } from '../../../lib/types'
import { STATUS_META } from '../../../lib/model'

/** Chapters by status as a bar and a legend, or the legend alone. */
export function StatusBar({ p, legendOnly }: { p: Project; legendOnly?: boolean }) {
  const counts = (Object.keys(STATUS_META) as ChapterStatus[]).map((s) => ({
    s,
    n: p.chapters.filter((c) => c.status === s).length,
  }))
  const total = Math.max(1, p.chapters.length)
  return (
    <>
      {!legendOnly && (
        <div className="status-bar">
          {counts.map(({ s, n }) =>
            n ? (
              <span
                key={s}
                style={{ flex: n / total, background: STATUS_META[s].color }}
                title={`${STATUS_META[s].label}: ${n}`}
              />
            ) : null,
          )}
        </div>
      )}
      <div className="status-legend">
        {counts.map(({ s, n }) => (
          <span key={s} className="small muted">
            <i style={{ background: STATUS_META[s].color }} /> {STATUS_META[s].label} {n}
          </span>
        ))}
      </div>
    </>
  )
}
