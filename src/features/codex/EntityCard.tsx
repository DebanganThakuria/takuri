import type { CSSProperties } from 'react'
import { routeHref } from '../../lib/router'
import { KIND_META } from '../../lib/actions'
import type { Entity, Project } from '../../lib/types'
import { Avatar } from '../../components/ui'

/** A codex entry as a card: picture, name, role or place, summary and power tier. */
export function EntityCard({ e, p }: { e: Entity; p: Project }) {
  const parent = p.entities.find((x) => x.id === e.parentId)
  const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const last = e.progression[e.progression.length - 1]
  const tier = sys && last?.tier !== undefined ? sys.tiers[last.tier] : undefined
  return (
    <a className="codex-card" href={routeHref('codex', e.kind, e.id)} style={{ '--c': e.color } as CSSProperties}>
      <div className="codex-card-top">
        {e.image ? (
          <img className="codex-card-img" src={e.image} alt="" />
        ) : (
          <Avatar entity={e} size={52} radius={16} />
        )}
        {e.status && e.status !== 'alive' && <span className={`life ${e.status}`}>{e.status}</span>}
      </div>
      <div className="codex-card-name">{e.name}</div>
      <div className="codex-card-role">
        {[e.role, parent?.name].filter(Boolean).join(' · ') || KIND_META[e.kind].label}
      </div>
      {e.summary && <p className="codex-card-sum">{e.summary}</p>}
      {tier && (
        <span className="tier-chip" style={{ '--t': tier.color } as CSSProperties}>
          {tier.name}
        </span>
      )}
    </a>
  )
}
