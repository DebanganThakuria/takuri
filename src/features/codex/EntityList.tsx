import { useState, type CSSProperties } from 'react'
import { Dice5, LayoutGrid, ListTree, MapPin, Plus, Search } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { useStore } from '../../lib/store'
import { go, routeHref } from '../../lib/router'
import { KIND_META, addEntity } from '../../lib/actions'
import { ENTITY_KINDS, type EntityKind } from '../../lib/types'
import { EntityCard } from './EntityCard'
import { KIND_ICON_COLOR } from './kinds'
import { LocationTree } from './LocationTree'
import { NameIdeas } from './NameIdeas'
import { GuideButton } from '../../components/guide/GuideButton'

/** One kind of codex entry as cards (or, for places, a nested tree), with search and tag filters. */
export function EntityList({ kind }: { kind: EntityKind }) {
  const p = useStore((s) => s.project)!
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [view, setView] = useState<'grid' | 'tree'>('grid')
  const [names, setNames] = useState(false)
  const all = p.entities.filter((e) => e.kind === kind)
  const tags = [...new Set(all.flatMap((e) => e.tags))].toSorted()
  const query = q.toLowerCase()
  const list = all
    .filter((e) => !tag || e.tags.includes(tag))
    .filter(
      (e) =>
        !query ||
        e.name.toLowerCase().includes(query) ||
        e.aliases.some((a) => a.toLowerCase().includes(query)) ||
        e.summary.toLowerCase().includes(query),
    )
    .toSorted((a, b) => a.name.localeCompare(b.name))

  const create = (name?: string) => {
    const e = addEntity(kind, name)
    go('codex', kind, e.id)
  }

  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-head">
          <div className="grow">
            <div className="title-row">
              <h1 className="display page-title">Codex</h1>
              <GuideButton id="codex" />
            </div>
            <p className="muted page-sub">
              Everything and everyone in your world. Link entries in chapters with [[Name]].
            </p>
          </div>
          <div className="row page-actions">
            <a className="btn btn-ghost" href={routeHref('codex', 'where')}>
              <MapPin /> Where is everyone
            </a>
            <button className="btn btn-ghost" onClick={() => setNames(true)}>
              <Dice5 /> Name ideas
            </button>
            <button className="btn btn-primary" onClick={() => create()}>
              <Plus /> New {KIND_META[kind].label.toLowerCase()}
            </button>
          </div>
        </header>
        <nav className="codex-tabs" aria-label="Kinds">
          {ENTITY_KINDS.map((k) => {
            const n = p.entities.filter((e) => e.kind === k).length
            return (
              <a
                key={k}
                href={routeHref('codex', k)}
                className={`codex-tab ${k === kind ? 'on' : ''}`}
                style={{ '--c': KIND_ICON_COLOR[k] } as CSSProperties}
              >
                <span className="codex-tab-dot" />
                {KIND_META[k].plural}
                <span className="faint">{n}</span>
              </a>
            )
          })}
        </nav>
        <div className="codex-filter">
          <div className="search-box">
            <Search />
            <input
              placeholder={`Search ${KIND_META[kind].plural.toLowerCase()}…`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {tags.length > 0 && (
            <div className="tag-row">
              {tags.map((t) => (
                <button key={t} className={`tag ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? null : t)}>
                  #{t}
                </button>
              ))}
            </div>
          )}
          <span className="spacer" />
          {kind === 'location' && (
            <div className="seg">
              <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')} title="Cards">
                <LayoutGrid />
              </button>
              <button className={view === 'tree' ? 'on' : ''} onClick={() => setView('tree')} title="Nested">
                <ListTree />
              </button>
            </div>
          )}
        </div>

        {list.length === 0 ? (
          <div className="empty panel" style={{ marginTop: '1rem' }}>
            <Spot kind="codex" />
            <h3>{all.length ? 'Nothing matches' : `No ${KIND_META[kind].plural.toLowerCase()} yet`}</h3>
            <p>{KIND_META[kind].blurb}</p>
            {!all.length && (
              <button className="btn btn-primary" onClick={() => create()}>
                <Plus /> Add the first one
              </button>
            )}
          </div>
        ) : view === 'tree' && kind === 'location' && !query ? (
          <LocationTree p={p} />
        ) : (
          <div className="codex-grid">
            {list.map((e) => (
              <EntityCard key={e.id} e={e} p={p} />
            ))}
            <button className="codex-card add" onClick={() => create()}>
              <Plus />
              <span>New {KIND_META[kind].label.toLowerCase()}</span>
            </button>
          </div>
        )}
      </div>
      {names && <NameIdeas kind={kind} onClose={() => setNames(false)} onUse={(n) => create(n)} />}
    </div>
  )
}
