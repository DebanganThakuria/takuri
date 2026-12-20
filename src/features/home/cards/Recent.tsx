import { useMemo, type CSSProperties } from 'react'
import { FileText, History } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import { KIND_META } from '../../../lib/actions'
import { relTime } from '../../../lib/util'
import type { Entity, Project } from '../../../lib/types'
import { Avatar } from '../../../components/ui'
import { STATUS_META } from '../../../lib/model'
import { stagger } from '../stagger'

/** The six chapters or codex entries edited most recently. */
export function Recent({ p }: { p: Project }) {
  const items = useMemo(() => {
    const ch = p.chapters.map((c) => ({
      id: c.id,
      at: c.updatedAt,
      title: c.title,
      kind: 'Chapter',
      href: routeHref('write', c.id),
      color: STATUS_META[c.status].color,
      entity: undefined as Entity | undefined,
    }))
    const en = p.entities.map((e) => ({
      id: e.id,
      at: e.updatedAt,
      title: e.name,
      kind: KIND_META[e.kind].label,
      href: routeHref('codex', e.kind, e.id),
      color: e.color,
      entity: e,
    }))
    return [...ch, ...en].toSorted((a, b) => b.at - a.at).slice(0, 6)
  }, [p.chapters, p.entities])
  return (
    <section className="panel dash-card recent" style={stagger(9)}>
      <h2 className="card-title">
        <History size={16} /> Recently edited
      </h2>
      {items.map((it) => (
        <a key={it.id} className="recent-row" href={it.href}>
          {it.entity ? (
            <Avatar entity={it.entity} size={26} radius={8} />
          ) : (
            <span className="recent-doc" style={{ '--c': it.color } as CSSProperties}>
              <FileText size={14} />
            </span>
          )}
          <span className="grow truncate">{it.title}</span>
          <span className="faint tiny">
            {it.kind} · {relTime(it.at)}
          </span>
        </a>
      ))}
    </section>
  )
}
