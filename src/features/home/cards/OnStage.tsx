import { useMemo, type CSSProperties } from 'react'
import { Users } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import { orderedChapters, KIND_META } from '../../../lib/actions'
import { mentionsOf } from '../../../lib/cache'
import { plural } from '../../../lib/util'
import type { Entity, Project } from '../../../lib/types'
import { Avatar } from '../../../components/ui'
import { stagger } from '../stagger'

/** Characters who carry the most chapters, with their standing. */
export function OnStage({ p }: { p: Project }) {
  const cast = useMemo(() => {
    const chapters = orderedChapters(p)
    const seen = new Map<string, { n: number; last: number }>()
    chapters.forEach((c, i) => {
      for (const e of mentionsOf(p, c)) {
        if (e.kind !== 'character') continue
        const s = seen.get(e.id) ?? { n: 0, last: 0 }
        s.n++
        s.last = i
        seen.set(e.id, s)
      }
    })
    const chars = p.entities.filter((e) => e.kind === 'character')
    return chars
      .map((e) => ({ e, ...(seen.get(e.id) ?? { n: 0, last: -1 }) }))
      .toSorted((a, b) => b.n - a.n || a.e.name.localeCompare(b.e.name))
      .slice(0, 6)
      .map((x) => ({ ...x, chapters }))
  }, [p])
  return (
    <section className="panel dash-card stage" style={stagger(4)}>
      <h2 className="card-title">
        <Users size={16} /> On stage
        <a className="card-link" href={routeHref('codex', 'character')}>
          All characters
        </a>
      </h2>
      {cast.length === 0 ? (
        <p className="muted small">
          Add characters in the codex and they’ll appear here as they show up in your chapters.
        </p>
      ) : (
        <div className="stage-list">
          {cast.map(({ e, n, last, chapters }) => (
            <a key={e.id} className="stage-row" href={routeHref('codex', e.kind, e.id)}>
              <Avatar entity={e} size={40} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="stage-name truncate">{e.name}</span>
                <span className="faint tiny truncate">
                  {e.role || KIND_META[e.kind].label}
                  {n ? ` · in ${plural(n, 'chapter')} · last seen ch ${last + 1}` : ' · not on the page yet'}
                </span>
              </span>
              <TierChip p={p} e={e} />
              {chapters.length > 0 && (
                <span className="stage-spark" aria-hidden="true">
                  {chapters.slice(-12).map((c) => (
                    <i
                      key={c.id}
                      className={mentionsOf(p, c).some((x) => x.id === e.id) ? 'on' : ''}
                      style={{ '--c': e.color } as CSSProperties}
                    />
                  ))}
                </span>
              )}
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

function TierChip({ p, e }: { p: Project; e: Entity }) {
  const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const last = e.progression[e.progression.length - 1]
  const tier = sys && last?.tier !== undefined ? sys.tiers[last.tier] : undefined
  if (!tier) return null
  return (
    <span className="tier-chip" style={{ '--t': tier.color } as CSSProperties}>
      {tier.name}
    </span>
  )
}
