import type { Entity, PowerSystem, ProgressEntry, Project } from '../../lib/types'
import { orderedChapters } from '../../lib/actions'
import { STAT_COLORS, sortEntries } from './progressionData'

/** A character's tier as a step line across chapters, with stats and compared characters overlaid. */
export function ProgressionChart({
  p,
  sys,
  e,
  entries,
  compare,
  hidden,
}: {
  p: Project
  sys: PowerSystem
  e: Entity
  entries: ProgressEntry[]
  compare: Entity[]
  hidden: string[]
}) {
  const chapters = orderedChapters(p)
  const W = 860
  const H = 300
  const padL = 110
  const padR = 40
  const padT = 20
  const padB = 46
  const n = Math.max(2, chapters.length)
  const xOf = (chId?: string) => {
    const i = chId ? chapters.findIndex((c) => c.id === chId) : -1
    return padL + ((i + 1) / n) * (W - padL - padR)
  }
  const tiers = sys.tiers.length
  const yTier = (t: number) => padT + (1 - (t + 0.5) / tiers) * (H - padT - padB)
  const allStats = entries.flatMap((x) => Object.values(x.stats))
  const maxStat = Math.max(1, ...allStats)
  const yStat = (v: number) => padT + (1 - v / maxStat) * (H - padT - padB)

  const stepPath = (list: ProgressEntry[]) => {
    const pts = list.filter((x) => x.tier !== undefined).map((x) => [xOf(x.chapterId), yTier(x.tier!)] as const)
    if (!pts.length) return ''
    let d = `M${pts[0][0]} ${pts[0][1]}`
    for (let i = 1; i < pts.length; i++) d += ` H${pts[i][0]} V${pts[i][1]}`
    d += ` H${W - padR}`
    return d
  }

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="prog-chart" role="img" aria-label={`${e.name}'s progression`}>
        {sys.tiers.map((t, i) => (
          <g key={t.id}>
            <rect
              x={padL}
              y={yTier(i) - (H - padT - padB) / tiers / 2}
              width={W - padL - padR}
              height={(H - padT - padB) / tiers}
              fill={t.color}
              opacity={i % 2 ? 0.05 : 0.09}
            />
            <text x={padL - 12} y={yTier(i) + 4} textAnchor="end" fontSize="12" fill={t.color} fontWeight="650">
              {t.name}
            </text>
          </g>
        ))}
        {chapters.map((c, i) => (
          <g key={c.id}>
            <line x1={xOf(c.id)} x2={xOf(c.id)} y1={padT} y2={H - padB} stroke="var(--line)" />
            <text x={xOf(c.id)} y={H - padB + 18} textAnchor="middle" fontSize="11" fill="var(--text-3)">
              {i + 1}
            </text>
          </g>
        ))}
        <text x={(W + padL) / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--text-3)">
          Chapter
        </text>
        {sys.stats.map((s, si) => {
          if (hidden.includes(s)) return null
          const pts = entries
            .filter((x) => x.stats[s] !== undefined)
            .map((x) => `${xOf(x.chapterId)},${yStat(x.stats[s])}`)
          if (pts.length < 1) return null
          const c = STAT_COLORS[si % STAT_COLORS.length]
          return (
            <g key={s}>
              <polyline
                points={pts.join(' ')}
                fill="none"
                stroke={c}
                strokeWidth="1.8"
                strokeDasharray="4 4"
                opacity="0.85"
              />
              {entries.map((x) =>
                x.stats[s] !== undefined ? (
                  <circle key={x.id} cx={xOf(x.chapterId)} cy={yStat(x.stats[s])} r="3" fill={c} />
                ) : null,
              )}
            </g>
          )
        })}
        {compare.map((o) => (
          <path
            key={o.id}
            d={stepPath(sortEntries(p, o.progression))}
            fill="none"
            stroke={o.color}
            strokeWidth="2.5"
            opacity="0.55"
            strokeLinejoin="round"
          />
        ))}
        <path
          d={stepPath(entries)}
          fill="none"
          stroke={e.color}
          strokeWidth="4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {entries
          .filter((x) => x.tier !== undefined)
          .map((x) => (
            <g key={x.id}>
              <circle
                cx={xOf(x.chapterId)}
                cy={yTier(x.tier!)}
                r="6.5"
                fill="var(--surface)"
                stroke={e.color}
                strokeWidth="3"
              />
              <title>{`${p.chapters.find((c) => c.id === x.chapterId)?.title ?? 'Before the story'}: ${sys.tiers[x.tier!]?.name}${x.note ? ` · ${x.note}` : ''}`}</title>
            </g>
          ))}
      </svg>
    </div>
  )
}
