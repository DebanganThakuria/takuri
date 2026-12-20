import { memo, type DragEvent, type MouseEvent, type RefObject } from 'react'
import type { Chapter } from '../../lib/types'
import { fmtNum } from '../../lib/util'
import { wordsOf } from '../../lib/cache'
import { STATUS_META } from '../../lib/model'

/** What a chapter row can ask of its tree, read through a ref so rows can stay memoised. */
export interface RowApi {
  dragStart: (id: string) => void
  dragOver: (e: DragEvent<HTMLDivElement>, id: string) => void
  dragEnd: () => void
  drop: () => void
  menu: (e: MouseEvent, c: Chapter) => void
  pick: (id: string) => void
  rename: (id: string, title: string | null) => void
}

/** One chapter in the tree: draggable, renamable in place, with its status and words. */
export const ChapterRow = memo(function ChapterRow({
  c,
  active,
  dropPos,
  dragging,
  renaming,
  api,
}: {
  c: Chapter
  active: boolean
  dropPos?: 'before' | 'after'
  dragging: boolean
  renaming: boolean
  api: RefObject<RowApi>
}) {
  const n = wordsOf(c)
  return (
    <div
      className={`ch-row ${active ? 'on' : ''} ${dropPos ? `drop-${dropPos}` : ''} ${dragging ? 'dragging' : ''}`}
      draggable={!renaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        api.current.dragStart(c.id)
      }}
      onDragOver={(e) => api.current.dragOver(e, c.id)}
      onDragEnd={() => api.current.dragEnd()}
      onDrop={() => api.current.drop()}
      onContextMenu={(e) => api.current.menu(e, c)}
      onClick={() => api.current.pick(c.id)}
    >
      <span
        className="ch-dot"
        style={{ background: STATUS_META[c.status].color }}
        title={STATUS_META[c.status].label}
      />
      {renaming ? (
        <input
          className="ghost-input"
          autoFocus
          defaultValue={c.title}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => api.current.rename(c.id, e.target.value || c.title)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      ) : (
        <span className="grow truncate">{c.title}</span>
      )}
      <span className="faint tiny ch-words">{n ? fmtNum(n) : ''}</span>
    </div>
  )
})
