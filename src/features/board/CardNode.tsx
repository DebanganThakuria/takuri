import { memo, type CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { CalendarDays, FileText } from 'lucide-react'
import { useStore } from '../../lib/store'
import { KIND_META, orderedChapters } from '../../lib/actions'
import type { BoardCard } from '../../lib/types'
import { AutoTextarea, Avatar } from '../../components/ui'
import { STATUS_META } from '../../lib/model'
import { cardColor } from './cards'
import { CardToolbar } from './CardToolbar'
import type { CardFlowNode } from './flow'

/** A card on the board: a sticky note, or a codex entry, chapter or event pinned by reference. */
export const CardNode = memo(function CardNode({ data, selected }: NodeProps<CardFlowNode>) {
  const { card, project: p } = data
  const update = useStore((s) => s.update)
  const color = cardColor(p, card)
  const handles = (
    <>
      <CardToolbar card={card} project={p} />
      <Handle type="source" position={Position.Top} id="t" />
      <Handle type="source" position={Position.Right} id="r" />
      <Handle type="source" position={Position.Bottom} id="b" />
      <Handle type="source" position={Position.Left} id="l" />
    </>
  )

  if (card.ref.type === 'note') {
    const setNote = (patch: Partial<BoardCard>) =>
      update((d) => {
        for (const b of d.boards) {
          const c = b.cards.find((x) => x.id === card.id)
          if (c) Object.assign(c, patch)
        }
      }, `note:${card.id}`)
    return (
      <div className={`bcard note ${selected ? 'sel' : ''}`} style={{ '--c': color } as CSSProperties}>
        {handles}
        <AutoTextarea
          className="note-text nodrag"
          value={card.text ?? ''}
          placeholder="Write a note…"
          onChange={(v) => setNote({ text: v })}
          ariaLabel="Note"
        />
      </div>
    )
  }

  if (card.ref.type === 'entity') {
    const e = p.entities.find((x) => x.id === card.ref.id)
    if (!e) return <div className="bcard missing">{handles}Deleted</div>
    return (
      <div className={`bcard ${selected ? 'sel' : ''}`} style={{ '--c': color } as CSSProperties}>
        {handles}
        <div className="row" style={{ gap: '0.7rem', alignItems: 'flex-start' }}>
          <Avatar entity={e} size={42} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="bcard-title">{e.name}</div>
            <div className="bcard-kind">{e.role || KIND_META[e.kind].label}</div>
          </div>
        </div>
        {e.summary && <p className="bcard-sum">{e.summary}</p>}
      </div>
    )
  }

  if (card.ref.type === 'chapter') {
    const ch = p.chapters.find((x) => x.id === card.ref.id)
    if (!ch) return <div className="bcard missing">{handles}Deleted</div>
    const n = orderedChapters(p).findIndex((x) => x.id === ch.id) + 1
    return (
      <div className={`bcard chapter ${selected ? 'sel' : ''}`} style={{ '--c': color } as CSSProperties}>
        {handles}
        <div className="bcard-kind row">
          <FileText size={13} /> Chapter {n} · {STATUS_META[ch.status].label}
        </div>
        <div className="bcard-title">{ch.title}</div>
        {ch.synopsis && <p className="bcard-sum">{ch.synopsis}</p>}
      </div>
    )
  }

  const ev = p.events.find((x) => x.id === card.ref.id)
  if (!ev) return <div className="bcard missing">{handles}Deleted</div>
  return (
    <div className={`bcard event ${selected ? 'sel' : ''}`} style={{ '--c': color } as CSSProperties}>
      {handles}
      <div className="bcard-kind row">
        <CalendarDays size={13} /> {p.calendar.unit} {ev.start}
      </div>
      <div className="bcard-title">{ev.title}</div>
      {ev.summary && <p className="bcard-sum">{ev.summary}</p>}
    </div>
  )
})
