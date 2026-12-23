import { Trash, X } from 'lucide-react'
import type { Board, Project, Thread } from '../../lib/types'
import { Swatches } from '../../components/ui'
import { cardTitle } from '../../lib/model'

const SUGGESTED = [
  'loves',
  'hates',
  'mentors',
  'rivals',
  'serves',
  'betrays',
  'hunts',
  'owes',
  'protects',
  'fears',
  'parent of',
  'sibling',
  'allied',
  'wants',
  'located in',
  'foreshadows',
  'causes',
]

/** Edits the selected thread: label, direction, colour and line style. */
export function ThreadPanel({
  thread,
  p,
  board,
  onChange,
  onDelete,
  onClose,
}: {
  thread: Thread
  p: Project
  board: Board
  onChange: (patch: Partial<Thread>) => void
  onDelete: () => void
  onClose: () => void
}) {
  const from = board.cards.find((c) => c.id === thread.from)
  const to = board.cards.find((c) => c.id === thread.to)
  return (
    <div className="thread-editor panel" role="dialog" aria-label="Edit thread">
      <div className="row">
        <strong className="small truncate grow">
          {from ? cardTitle(p, from)?.slice(0, 24) : '?'} <span className="faint">→</span>{' '}
          {to ? cardTitle(p, to)?.slice(0, 24) : '?'}
        </strong>
        <button
          className="icon-btn sm"
          title="Swap direction"
          onClick={() => onChange({ from: thread.to, to: thread.from })}
        >
          ⇄
        </button>
        <button className="icon-btn sm" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </div>
      <input
        className="input"
        autoFocus
        placeholder="How are they connected?"
        value={thread.label}
        onChange={(e) => onChange({ label: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && onClose()}
      />
      <div className="thread-sugg">
        {SUGGESTED.map((s) => (
          <button key={s} onClick={() => onChange({ label: s })} className={thread.label === s ? 'on' : ''}>
            {s}
          </button>
        ))}
      </div>
      <Swatches value={thread.color} onChange={(c) => onChange({ color: c })} />
      <div className="row" style={{ marginTop: '0.2rem' }}>
        <div className="seg">
          {(['solid', 'dashed', 'dotted'] as const).map((s) => (
            <button key={s} className={thread.style === s ? 'on' : ''} onClick={() => onChange({ style: s })}>
              {s[0].toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn btn-sm btn-ghost btn-danger" onClick={onDelete}>
          <Trash /> Cut thread
        </button>
      </div>
    </div>
  )
}
