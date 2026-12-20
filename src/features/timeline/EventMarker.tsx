import type { CSSProperties, PointerEvent } from 'react'
import { chapterNumber } from '../../lib/actions'
import type { Project, TimelineEvent } from '../../lib/types'
import { formatTime } from '../../lib/files'
import { Avatar } from '../../components/ui'

/** One event on the visual timeline: a pin, or a bar for a span, with its time, chapter and people. */
export function EventMarker({
  p,
  ev,
  color,
  left,
  top,
  span,
  selected,
  drag,
  onPointerDown,
  onSelect,
}: {
  p: Project
  ev: TimelineEvent
  color: string
  left: number
  top: number
  span: number
  selected: boolean
  drag: { dx: number; dy: number } | null
  onPointerDown: (e: PointerEvent) => void
  onSelect: () => void
}) {
  const people = ev.entityIds.map((id) => p.entities.find((e) => e.id === id)).filter(Boolean)
  return (
    <div
      className={`tl-ev ${selected ? 'sel' : ''} ${drag ? 'dragging' : ''} ${span ? 'range' : ''}`}
      style={
        {
          left,
          top,
          '--c': color,
          '--span': `${span}px`,
          transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
        } as CSSProperties
      }
      onPointerDown={onPointerDown}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      tabIndex={0}
      role="button"
    >
      {span > 0 && <span className="tl-span" />}
      <span className="tl-pin" />
      <span className="tl-ev-body">
        <span className="tl-ev-title">{ev.title}</span>
        <span className="tl-ev-meta">
          {formatTime(ev.start)}
          {ev.end !== undefined && `–${formatTime(ev.end)}`}
          {ev.chapterId && ` · ch ${chapterNumber(p, ev.chapterId)}`}
          {people.length > 0 && (
            <span className="tl-faces" aria-hidden="true">
              {people.slice(0, 3).map((e) => (
                <Avatar key={e!.id} entity={e!} size={16} radius={5} />
              ))}
            </span>
          )}
        </span>
      </span>
    </div>
  )
}
