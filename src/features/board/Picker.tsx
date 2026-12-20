import { useState, type ReactNode } from 'react'
import { CalendarDays, FileText, Pencil, Search, X } from 'lucide-react'
import { useStore } from '../../lib/store'
import { KIND_META, orderedChapters } from '../../lib/actions'
import type { Board, BoardCard } from '../../lib/types'
import { Avatar } from '../../components/ui'
import { STATUS_META } from '../../lib/model'

/** Side panel for pinning codex entries, chapters and events that are not on the board yet. */
export function Picker({
  board,
  onClose,
  onAdd,
}: {
  board: Board
  onClose: () => void
  onAdd: (ref: BoardCard['ref']) => void
}) {
  const p = useStore((s) => s.project)!
  const [q, setQ] = useState('')
  const onBoard = new Set(board.cards.map((c) => c.ref.id))
  const query = q.toLowerCase()
  const match = (s: string) => !query || s.toLowerCase().includes(query)
  const groups: {
    title: string
    items: { key: string; label: string; sub: string; icon: ReactNode; ref: BoardCard['ref'] }[]
  }[] = [
    {
      title: 'Codex',
      items: p.entities
        .filter((e) => !onBoard.has(e.id) && match(e.name))
        .map((e) => ({
          key: e.id,
          label: e.name,
          sub: e.role || KIND_META[e.kind].label,
          icon: <Avatar entity={e} size={26} radius={8} />,
          ref: { type: 'entity', id: e.id },
        })),
    },
    {
      title: 'Chapters',
      items: orderedChapters(p)
        .filter((c) => !onBoard.has(c.id) && match(c.title))
        .map((c) => ({
          key: c.id,
          label: c.title,
          sub: STATUS_META[c.status].label,
          icon: <FileText size={18} />,
          ref: { type: 'chapter', id: c.id },
        })),
    },
    {
      title: 'Timeline events',
      items: p.events
        .filter((e) => !onBoard.has(e.id) && match(e.title))
        .map((e) => ({
          key: e.id,
          label: e.title,
          sub: `${p.calendar.unit} ${e.start}`,
          icon: <CalendarDays size={18} />,
          ref: { type: 'event', id: e.id },
        })),
    },
  ]
  return (
    <aside className="picker panel" aria-label="Add to board">
      <div className="row" style={{ padding: '0.8rem 0.8rem 0.4rem' }}>
        <div className="pal-search grow" style={{ padding: '0 0.4rem', border: 0 }}>
          <Search />
          <input
            autoFocus
            placeholder="Find anything to pin…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onClose()}
          />
        </div>
        <button className="icon-btn sm" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </div>
      <div className="picker-list">
        {groups.map((g) =>
          g.items.length ? (
            <div key={g.title}>
              <div className="pal-group">{g.title}</div>
              {g.items.map((it) => (
                <button key={it.key} className="pal-item" onClick={() => onAdd(it.ref)}>
                  <span className="pal-icon" style={{ width: 28 }}>
                    {it.icon}
                  </span>
                  <span className="grow truncate">{it.label}</span>
                  <span className="faint tiny">{it.sub}</span>
                </button>
              ))}
            </div>
          ) : null,
        )}
        {groups.every((g) => !g.items.length) && (
          <p className="muted small" style={{ padding: '1rem' }}>
            {q ? 'Nothing matches.' : 'Everything is already on this board.'} Create more in the{' '}
            <a href="#/codex">Codex</a>.
          </p>
        )}
      </div>
      <div className="faint tiny" style={{ padding: '0.6rem 1rem', borderTop: '1px solid var(--line)' }}>
        <Pencil size={11} /> Tip: drag from a card’s edge to another card to tie a thread.
      </div>
    </aside>
  )
}
