import type { CSSProperties } from 'react'
import { useState } from 'react'
import { Check, Plus, Trash, Ellipsis, Pencil } from 'lucide-react'
import { useStore } from '../../lib/store'
import { undoToast } from '../../lib/actions'
import type { Arc, Chapter } from '../../lib/types'
import { AutoTextarea, InlineText, Swatches, confirmAction, useMenu } from '../../components/ui'

/** One arc across the chapter columns: its beats, editable and draggable between chapters. */
export function ArcRow({
  a,
  chapters,
  drag,
  setDrag,
  moveBeat,
  addBeat,
  setEdit,
  patchArc,
  menu,
}: {
  a: Arc
  chapters: Chapter[]
  drag: { arcId: string; beatId: string } | null
  setDrag: (d: { arcId: string; beatId: string } | null) => void
  moveBeat: (arc: string, ch?: string) => void
  addBeat: (arc: string, ch?: string) => void
  setEdit: (e: { arcId: string; beatId: string }) => void
  patchArc: (id: string, fn: (a: Arc) => void, tag?: string) => void
  menu: ReturnType<typeof useMenu>
}) {
  const update = useStore((s) => s.update)
  const [colorOpen, setColorOpen] = useState(false)
  const done = a.beats.filter((b) => b.done).length
  const cell = (chapterId?: string) => {
    const beats = a.beats.filter((b) =>
      chapterId ? b.chapterId === chapterId : !b.chapterId || !chapters.some((c) => c.id === b.chapterId),
    )
    return (
      <div
        key={chapterId ?? 'none'}
        className={`arcs-cell ${chapterId ? '' : 'unplaced'}`}
        onDragOver={(e) => drag && e.preventDefault()}
        onDrop={() => moveBeat(a.id, chapterId)}
        onDoubleClick={() => addBeat(a.id, chapterId)}
      >
        {beats.map((b) => (
          <button
            key={b.id}
            className={`beat ${b.done ? 'done' : ''}`}
            style={{ '--c': a.color } as CSSProperties}
            draggable
            onDragStart={() => setDrag({ arcId: a.id, beatId: b.id })}
            onDragEnd={() => setDrag(null)}
            onClick={() => setEdit({ arcId: a.id, beatId: b.id })}
            title={b.note}
          >
            {b.done && <Check size={12} />}
            {b.title || 'Untitled beat'}
          </button>
        ))}
        <button className="cell-add" onClick={() => addBeat(a.id, chapterId)} aria-label="Add beat">
          <Plus size={14} />
        </button>
      </div>
    )
  }
  return (
    <>
      <div className="arcs-head" style={{ '--c': a.color } as CSSProperties}>
        <div className="row" style={{ gap: '0.3rem' }}>
          <button className="arc-swatch" onClick={() => setColorOpen(!colorOpen)} aria-label="Arc colour" />
          <InlineText
            className="ghost-input arc-name"
            value={a.name}
            onChange={(v) => patchArc(a.id, (x) => void (x.name = v), `arcname:${a.id}`)}
            ariaLabel="Arc name"
          />
          <button
            className="icon-btn sm"
            aria-label="Arc options"
            aria-haspopup="menu"
            onClick={(e) =>
              menu.openAt(e.currentTarget, [
                { label: 'Change colour', icon: <Pencil />, run: () => setColorOpen(true) },
                {
                  label: 'Delete arc',
                  icon: <Trash />,
                  danger: true,
                  run: async () => {
                    if (
                      !(await confirmAction(`Delete the arc “${a.name}”?`, {
                        message: a.beats.length
                          ? `Its ${a.beats.length} ${a.beats.length === 1 ? 'beat goes' : 'beats go'} with it. You can undo right after.`
                          : 'It has no beats yet.',
                        confirmLabel: 'Delete arc',
                      }))
                    )
                      return
                    update((d) => void (d.arcs = d.arcs.filter((x) => x.id !== a.id)))
                    undoToast(`Deleted ${a.name}`)
                  },
                },
              ])
            }
          >
            <Ellipsis />
          </button>
        </div>
        {colorOpen && (
          <div style={{ margin: '0.4rem 0' }}>
            <Swatches
              value={a.color}
              onChange={(c) => {
                patchArc(a.id, (x) => void (x.color = c))
                setColorOpen(false)
              }}
            />
          </div>
        )}
        <AutoTextarea
          className="arc-sum"
          value={a.summary}
          placeholder="What this arc is about"
          onChange={(v) => patchArc(a.id, (x) => void (x.summary = v), `arcsum:${a.id}`)}
          ariaLabel="Arc summary"
        />
        {a.beats.length > 0 && (
          <div className="arc-progress" title={`${done} of ${a.beats.length} beats written`}>
            <span style={{ width: `${(done / a.beats.length) * 100}%` }} />
          </div>
        )}
      </div>
      {chapters.map((c) => cell(c.id))}
      {cell(undefined)}
    </>
  )
}
