import { useMemo } from 'react'
import { Flame } from 'lucide-react'
import { fmtNum, toISODate } from '../../../lib/util'
import type { Project } from '../../../lib/types'
import { stagger } from '../stagger'
import { Heatmap } from './Heatmap'

/** Words per day for the last two weeks, plus the long view. */
export function Rhythm({ p, now }: { p: Project; now: Date }) {
  const days = useMemo(() => {
    const out: { key: string; label: string; v: number; isToday: boolean }[] = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const key = toISODate(d)
      out.push({
        key,
        label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
        v: p.writingLog[key] ?? 0,
        isToday: i === 0,
      })
    }
    return out
  }, [p.writingLog, now])
  const week = days.slice(7).reduce((n, d) => n + d.v, 0)
  const prevWeek = days.slice(0, 7).reduce((n, d) => n + d.v, 0)
  const best = Math.max(...days.map((d) => d.v))
  const max = Math.max(p.dailyGoal * 1.25, best, 1)
  const W = 420
  const H = 128
  const bw = W / days.length
  const goalY = H - (p.dailyGoal / max) * (H - 18)
  const change = prevWeek ? Math.round(((week - prevWeek) / prevWeek) * 100) : 0
  return (
    <section className="panel dash-card rhythm" style={stagger(2)}>
      <h2 className="card-title">
        <Flame size={16} /> Writing rhythm
      </h2>
      <p className="rhythm-line">
        <strong>{fmtNum(week)}</strong> words this week
        {prevWeek > 0 && (
          <span className={change >= 0 ? 'up' : 'down'}>
            {' '}
            {change >= 0 ? '↑' : '↓'} {Math.abs(change)}% on last week
          </span>
        )}
      </p>
      <svg
        className="rhythm-chart"
        viewBox={`0 0 ${W} ${H + 18}`}
        role="img"
        aria-label="Words written per day, last 14 days"
      >
        <line x1="0" x2={W} y1={goalY} y2={goalY} stroke="var(--accent)" strokeOpacity="0.5" strokeDasharray="4 5" />
        <text x={W} y={goalY - 5} textAnchor="end" fontSize="10" fill="var(--text-3)" fontFamily="var(--font-ui)">
          goal
        </text>
        {days.map((d, i) => {
          const h = d.v ? Math.max(4, (d.v / max) * (H - 18)) : 2
          const met = d.v >= p.dailyGoal
          return (
            <g key={d.key}>
              <rect
                x={i * bw + bw * 0.18}
                y={H - h}
                width={bw * 0.64}
                height={h}
                rx="4"
                fill={
                  d.isToday
                    ? 'var(--accent-2)'
                    : met
                      ? 'var(--accent)'
                      : 'color-mix(in srgb, var(--accent) 45%, var(--surface-3))'
                }
              >
                <title>{`${d.key}: ${fmtNum(d.v)} words`}</title>
              </rect>
              <text
                x={i * bw + bw / 2}
                y={H + 14}
                textAnchor="middle"
                fontSize="10"
                fill={d.isToday ? 'var(--text)' : 'var(--text-3)'}
                fontFamily="var(--font-ui)"
              >
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="rhythm-heat">
        <div className="faint tiny" style={{ marginBottom: '0.4rem' }}>
          Last 20 weeks
        </div>
        <Heatmap log={p.writingLog} goal={p.dailyGoal} now={now} />
      </div>
    </section>
  )
}
