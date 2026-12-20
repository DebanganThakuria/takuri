import { useMemo } from 'react'
import { go } from '../../lib/router'
import type { Chapter, Project } from '../../lib/types'
import { IMPORTANCE } from './importance'

/** Plants drawn as arcs from the chapter they are planted in to their payoff. */
export function PlantArcs({
  p,
  chapters,
  hover,
  setHover,
}: {
  p: Project
  chapters: Chapter[]
  hover: string | null
  setHover: (id: string | null) => void
}) {
  const W = 1000
  const H = 190
  const base = 150
  const pad = 30
  const x = (id?: string) => {
    const i = chapters.findIndex((c) => c.id === id)
    return pad + (i / Math.max(1, chapters.length - 1)) * (W - pad * 2)
  }
  const arcs = useMemo(() => p.plants.filter((pl) => pl.plantedIn), [p.plants])
  return (
    <div className="panel plant-arcs">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Foreshadowing across chapters">
        <line x1={pad} x2={W - pad} y1={base} y2={base} stroke="var(--line-2)" strokeWidth="2" />
        {chapters.map((c, i) => (
          <g key={c.id} style={{ cursor: 'pointer' }} onClick={() => go('write', c.id)}>
            <circle cx={x(c.id)} cy={base} r="5" fill="var(--surface-3)" stroke="var(--line-2)" />
            <text x={x(c.id)} y={base + 24} textAnchor="middle" fontSize="12" fill="var(--text-3)">
              {i + 1}
            </text>
            <title>{c.title}</title>
          </g>
        ))}
        {arcs.map((pl) => {
          const x1 = x(pl.plantedIn)
          const paid = !!pl.paidIn
          const x2 = paid ? x(pl.paidIn) : W - pad + 10
          const h = Math.min(130, 30 + Math.abs(x2 - x1) * 0.35)
          const d = `M${x1} ${base} C ${x1} ${base - h}, ${x2} ${base - h}, ${x2} ${base}`
          const color = paid ? 'var(--ok)' : 'var(--accent)'
          const on = hover === pl.id
          return (
            <g
              key={pl.id}
              onMouseEnter={() => setHover(pl.id)}
              onMouseLeave={() => setHover(null)}
              opacity={hover && !on ? 0.25 : 1}
            >
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={IMPORTANCE[pl.importance].w + (on ? 1.5 : 0)}
                strokeDasharray={paid ? undefined : '6 6'}
                strokeLinecap="round"
              />
              <circle cx={x1} cy={base} r="7" fill={color} />
              {paid && <circle cx={x2} cy={base} r="7" fill="var(--surface)" stroke={color} strokeWidth="3" />}
              <title>{`${pl.title}${paid ? '' : ' (waiting for payoff)'}`}</title>
            </g>
          )
        })}
      </svg>
      <div className="row small muted" style={{ gap: '1.2rem', marginTop: '0.3rem' }}>
        <span>
          <i className="leg solid" /> paid off
        </span>
        <span>
          <i className="leg dashed" /> still waiting
        </span>
        <span className="faint">Thicker lines matter more.</span>
      </div>
    </div>
  )
}
