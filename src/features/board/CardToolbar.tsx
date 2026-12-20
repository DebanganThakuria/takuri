import { NodeToolbar, Position, useReactFlow } from '@xyflow/react'
import { ExternalLink, RotateCcw, Trash2 } from 'lucide-react'
import { routeHref } from '../../lib/router'
import { useStore } from '../../lib/store'
import type { BoardCard, Project } from '../../lib/types'
import { CARD_COLORS } from './cards'

/** Where a pinned card leads: its codex entry, chapter or the timeline. */
function openHref(p: Project, card: BoardCard) {
  const { type, id } = card.ref
  if (type === 'entity') {
    const e = p.entities.find((x) => x.id === id)
    return e && routeHref('codex', e.kind, e.id)
  }
  if (type === 'chapter') return id && routeHref('write', id)
  if (type === 'event') return routeHref('timeline')
  return undefined
}

/** Quick actions above the card while it is the only one selected: open, recolour, remove. */
export function CardToolbar({ card, project }: { card: BoardCard; project: Project }) {
  const update = useStore((s) => s.update)
  const flow = useReactFlow()
  const href = openHref(project, card)
  const setColor = (color: string | undefined) =>
    update((d) => {
      for (const b of d.boards) {
        const c = b.cards.find((x) => x.id === card.id)
        if (c) c.color = color
      }
    }, `card-color:${card.id}`)

  return (
    <NodeToolbar position={Position.Top} offset={10} className="card-toolbar nodrag">
      {href && (
        <a className="btn btn-sm" href={href}>
          <ExternalLink /> Open
        </a>
      )}
      <div className="card-toolbar-colors" role="group" aria-label="Card colour">
        {CARD_COLORS.map((c) => (
          <button
            key={c}
            className={card.color === c ? 'on' : ''}
            style={{ background: c }}
            aria-label={`Colour ${c}`}
            aria-pressed={card.color === c}
            onClick={() => setColor(c)}
          />
        ))}
        {card.ref.type !== 'note' && card.color && (
          <button
            className="reset"
            aria-label="Use the default colour"
            title="Use the default colour"
            onClick={() => setColor(undefined)}
          >
            <RotateCcw />
          </button>
        )}
      </div>
      <button
        className="icon-btn sm"
        aria-label="Remove from board"
        title="Remove from board"
        onClick={() => void flow.deleteElements({ nodes: [{ id: card.id }] })}
      >
        <Trash2 />
      </button>
      <span className="card-toolbar-hint faint tiny">Drag from an edge to tie a thread</span>
    </NodeToolbar>
  )
}
