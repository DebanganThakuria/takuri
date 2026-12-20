import { useMemo } from 'react'
import { ArrowRight, BookMarked } from 'lucide-react'
import { excerptOf } from '../../../lib/store'
import { routeHref } from '../../../lib/router'
import { orderedChapters } from '../../../lib/actions'
import { wordsOf } from '../../../lib/cache'
import { fmtNum, relTime } from '../../../lib/util'
import type { Project } from '../../../lib/types'
import { STATUS_META } from '../../../lib/model'
import { stagger } from '../stagger'

/** The chapter edited last, with an excerpt, its progress and what comes next. */
export function ContinueCard({ p }: { p: Project }) {
  const last = useMemo(() => p.chapters.toSorted((a, b) => b.updatedAt - a.updatedAt)[0], [p.chapters])
  if (!last) return null
  const words = wordsOf(last)
  const ordered = orderedChapters(p)
  const n = ordered.findIndex((c) => c.id === last.id) + 1
  const next = ordered[n]
  const excerpt = excerptOf(last.body, 420)
  const pct = last.wordGoal ? Math.min(1, words / last.wordGoal) : 0
  return (
    <section className="panel dash-card continue" style={stagger(1)}>
      <h2 className="card-title">
        <BookMarked size={16} /> Where you left off
      </h2>
      <div className="continue-ch">
        <span className="faint">Chapter {n}</span>
        <span className="display">{last.title}</span>
      </div>
      {last.synopsis && excerpt && <p className="continue-syn faint small">{last.synopsis}</p>}
      <p className="continue-snip">{excerpt || last.synopsis || 'An empty page, waiting.'}</p>
      {next && (
        <a className="next-up" href={routeHref('write', next.id)}>
          <span className="faint tiny">Next up</span>
          <span className="next-up-title truncate">
            {n + 1}. {next.title}
          </span>
          {next.synopsis && <span className="faint small truncate next-up-syn">{next.synopsis}</span>}
          <span className="chip" style={{ marginLeft: 'auto' }}>
            <span className="dot" style={{ background: STATUS_META[next.status].color }} />
            {STATUS_META[next.status].label}
          </span>
        </a>
      )}
      <div className="continue-foot">
        <a className="btn btn-primary" href={routeHref('write', last.id)}>
          Open chapter <ArrowRight />
        </a>
        <span className="spacer" />
        {last.wordGoal ? (
          <span className="mini-progress" title={`${fmtNum(words)} of ${fmtNum(last.wordGoal)} words`}>
            <span className="faint small">
              {fmtNum(words)} / {fmtNum(last.wordGoal)}
            </span>
            <span className="mini-track">
              <span style={{ width: `${pct * 100}%` }} />
            </span>
          </span>
        ) : (
          <span className="faint small">
            {fmtNum(words)} words · edited {relTime(last.updatedAt)}
          </span>
        )}
      </div>
    </section>
  )
}
