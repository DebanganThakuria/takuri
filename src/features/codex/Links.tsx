import { useMemo } from 'react'
import { CalendarDays, FileText, Map as MapIcon, Waypoints } from 'lucide-react'
import { useStore } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { KIND_META, orderedChapters } from '../../lib/actions'
import type { Entity } from '../../lib/types'
import { fmtNum, plural } from '../../lib/util'
import { Avatar } from '../../components/ui'
import { linksOf } from './entityLinks'

/** The Appearances & links tab: chapters, threads, timeline events and maps for one entry. */
export function Links({ e }: { e: Entity }) {
  const p = useStore((s) => s.project)!
  const data = useMemo(() => linksOf(p, e), [p, e])

  return (
    <div className="links-grid">
      <section className="panel">
        <div className="section-title">
          <FileText size={14} /> Appears in {plural(data.appearances.length, 'chapter')}
          {data.pov.length > 0 && <span className="faint">· POV in {data.pov.length}</span>}
        </div>
        {data.total > 0 && (
          <div className="presence" title="Presence across the manuscript">
            {orderedChapters(p).map((c) => {
              const a = data.appearances.find((x) => x.c.id === c.id)
              return (
                <span
                  key={c.id}
                  className={a ? 'on' : ''}
                  style={{
                    opacity: a ? Math.min(1, 0.35 + a.n * 0.12) : undefined,
                    background: a ? e.color : undefined,
                  }}
                  title={`${c.title}${a ? `: ${a.n} mentions` : ''}`}
                />
              )
            })}
          </div>
        )}
        {data.appearances.length === 0 && <p className="muted small">Not mentioned in any chapter yet.</p>}
        {data.appearances.map(({ c, i, n }) => (
          <a key={c.id} className="link-row" href={routeHref('write', c.id)}>
            <span className="faint tiny" style={{ width: '1.6rem' }}>
              {i + 1}
            </span>
            <span className="grow truncate">{c.title}</span>
            <span className="faint tiny">{plural(n, 'mention')}</span>
          </a>
        ))}
      </section>
      <section className="panel">
        <div className="section-title">
          <Waypoints size={14} /> Threads
        </div>
        {data.threads.length === 0 && <p className="muted small">No threads on any board yet.</p>}
        {data.threads.map((t, i) => (
          <a key={i} className="link-row" href={routeHref('board', t.boardId)}>
            <span className="thread-swatch" style={{ background: t.color }} />
            <span className="grow">
              {t.out ? (
                <>
                  <span className="faint">{t.label || 'linked to'}</span>{' '}
                  <strong style={{ color: t.otherColor }}>{t.other}</strong>
                </>
              ) : (
                <>
                  <strong style={{ color: t.otherColor }}>{t.other}</strong>{' '}
                  <span className="faint">{t.label || 'linked to'} them</span>
                </>
              )}
            </span>
            <span className="faint tiny">{t.board}</span>
          </a>
        ))}
        {(data.factions.length > 0 || data.inside.length > 0) && <div className="divider" />}
        {data.factions.map((f) => (
          <a key={f.id} className="link-row" href={routeHref('codex', f.kind, f.id)}>
            <Avatar entity={f} size={20} radius={6} /> <span className="grow">Member of {f.name}</span>
          </a>
        ))}
        {data.inside.map((f) => (
          <a key={f.id} className="link-row" href={routeHref('codex', f.kind, f.id)}>
            <Avatar entity={f} size={20} radius={6} />
            <span className="grow">{f.name}</span>
            <span className="faint tiny">
              {e.kind === 'location' ? (f.kind === 'location' ? 'inside' : 'lives here') : KIND_META[f.kind].label}
            </span>
          </a>
        ))}
      </section>
      <section className="panel">
        <div className="section-title">
          <CalendarDays size={14} /> On the timeline
        </div>
        {data.events.length === 0 && <p className="muted small">Not part of any timeline event.</p>}
        {data.events.map((ev) => (
          <a key={ev.id} className="link-row" href={routeHref('timeline')}>
            <span className="faint tiny" style={{ width: '3.2rem' }}>
              {fmtNum(ev.start)}
            </span>
            <span className="grow">{ev.title}</span>
          </a>
        ))}
      </section>
      <section className="panel">
        <div className="section-title">
          <MapIcon size={14} /> On maps
        </div>
        {data.pins.length + data.journeys.length + data.placed.length + data.tileJourneys.length === 0 && (
          <p className="muted small">Not pinned on any map.</p>
        )}
        {data.pins.map(({ m, pin }) => (
          <a key={pin.id} className="link-row" href={routeHref('atlas', m.id)}>
            <span className="grow">Pinned on {m.name}</span>
          </a>
        ))}
        {data.placed.map(({ m }) => (
          <a key={m.id} className="link-row" href={routeHref('atlas', m.id)}>
            <span className="grow">On the map: {m.name}</span>
          </a>
        ))}
        {data.tileJourneys.map(({ m, j }) => (
          <a key={j.id} className="link-row" href={routeHref('atlas', m.id)}>
            <span className="thread-swatch" style={{ background: j.color }} />
            <span className="grow">
              Journey across {m.name} ({plural(j.stops.length, 'stop')})
            </span>
          </a>
        ))}
        {data.journeys.map(({ m, j }) => (
          <a key={j.id} className="link-row" href={routeHref('atlas', m.id)}>
            <span className="thread-swatch" style={{ background: j.color }} />
            <span className="grow">
              Journey across {m.name} ({plural(j.pinIds.length, 'stop')})
            </span>
          </a>
        ))}
      </section>
    </div>
  )
}
