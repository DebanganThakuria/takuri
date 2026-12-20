import type { CSSProperties, ReactNode } from 'react'
import { routeHref } from '../../lib/router'
import type { Entity, Project } from '../../lib/types'
import { Avatar } from '../../components/ui'

/** Places nested inside one another, with the people based in each. */
export function LocationTree({ p }: { p: Project }) {
  const locs = p.entities.filter((e) => e.kind === 'location')
  const ids = new Set(locs.map((l) => l.id))
  const roots = locs.filter((l) => !l.parentId || !ids.has(l.parentId))
  const render = (l: Entity, depth: number): ReactNode => {
    const kids = locs.filter((x) => x.parentId === l.id)
    const people = p.entities.filter((x) => x.kind !== 'location' && x.parentId === l.id)
    return (
      <div key={l.id}>
        <a
          className="loc-row"
          href={routeHref('codex', 'location', l.id)}
          style={{ paddingLeft: `${0.8 + depth * 1.6}rem`, '--c': l.color } as CSSProperties}
        >
          <span className="loc-dot" />
          <strong>{l.name}</strong>
          <span className="muted small truncate grow">{l.summary}</span>
          {people.length > 0 && (
            <span className="loc-people">
              {people.slice(0, 5).map((x) => (
                <Avatar key={x.id} entity={x} size={22} radius={7} />
              ))}
            </span>
          )}
        </a>
        {kids.map((k) => render(k, depth + 1))}
      </div>
    )
  }
  return <div className="panel loc-tree">{roots.map((r) => render(r, 0))}</div>
}
