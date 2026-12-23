import { memo, useDeferredValue, useState, type MouseEvent } from 'react'
import {
  ArrowRightLeft,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus,
  FolderPlus,
  Pencil,
  Plus,
  Trash,
} from 'lucide-react'
import { useLatest } from '../../lib/hooks'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import {
  addChapter,
  addVolume,
  deleteChapter,
  orderedChapters,
  patchChapter,
  takeSnapshot,
  undoToast,
} from '../../lib/actions'
import type { Chapter, Project, Volume } from '../../lib/types'
import { countWords, fmtNum, uid, now } from '../../lib/util'
import { wordsOf } from '../../lib/cache'
import { confirmAction, useMenu } from '../../components/ui'
import { ChapterRow, type RowApi } from './ChapterRow'

/** The tree follows the project a beat behind typing, so keystrokes stay instant. */
export function ChapterTree({ activeId, onPick }: { activeId?: string; onPick: () => void }) {
  const live = useStore((s) => s.project)!
  const p = useDeferredValue(live)
  return <ChapterTreeView p={p} activeId={activeId} onPick={onPick} />
}

const ChapterTreeView = memo(function ChapterTreeView({
  p,
  activeId,
  onPick,
}: {
  p: Project
  activeId?: string
  onPick: () => void
}) {
  const update = useStore((s) => s.update)
  const menu = useMenu()
  const [drag, setDrag] = useState<{ id: string; over?: string; pos?: 'before' | 'after'; vol?: string } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const volumes = p.volumes.toSorted((a, b) => a.order - b.order)

  const drop = () => {
    if (!drag) return
    const { id, over, pos, vol } = drag
    setDrag(null)
    if (!over && !vol) return
    update((d) => {
      const moving = d.chapters.find((c) => c.id === id)
      if (!moving) return
      const target = over ? d.chapters.find((c) => c.id === over) : undefined
      const volId = target?.volumeId ?? vol!
      const list = d.chapters.filter((c) => c.volumeId === volId && c.id !== id).toSorted((a, b) => a.order - b.order)
      let idx = target ? list.findIndex((c) => c.id === target.id) + (pos === 'after' ? 1 : 0) : list.length
      if (idx < 0) idx = list.length
      list.splice(idx, 0, moving)
      const oldVol = moving.volumeId
      moving.volumeId = volId
      list.forEach((c, i) => (c.order = i))
      if (oldVol !== volId)
        d.chapters
          .filter((c) => c.volumeId === oldVol)
          .toSorted((a, b) => a.order - b.order)
          .forEach((c, i) => (c.order = i))
    })
  }

  const chapterMenu = (e: MouseEvent, c: Chapter) =>
    menu.open(e, [
      { label: 'Rename', icon: <Pencil />, run: () => setRenaming(c.id) },
      {
        label: 'Duplicate',
        icon: <Copy />,
        run: () =>
          update((d) => {
            const src = d.chapters.find((x) => x.id === c.id)!
            d.chapters.filter((x) => x.volumeId === c.volumeId && x.order > c.order).forEach((x) => x.order++)
            d.chapters.push({
              ...JSON.parse(JSON.stringify(src)),
              id: uid('ch'),
              title: `${c.title} (copy)`,
              order: c.order + 1,
              snapshots: [],
              suggestions: [],
              createdAt: now(),
              updatedAt: now(),
            })
          }),
      },
      { label: 'Take snapshot', icon: <Camera />, run: () => takeSnapshot(c.id, 'Manual snapshot') },
      ...volumes
        .filter((v) => v.id !== c.volumeId)
        .map((v) => ({
          label: `Move to ${v.title}`,
          icon: <ArrowRightLeft />,
          run: () =>
            update((d) => {
              const x = d.chapters.find((y) => y.id === c.id)!
              const from = x.volumeId
              x.order = d.chapters.filter((y) => y.volumeId === v.id).length
              x.volumeId = v.id
              d.chapters
                .filter((y) => y.volumeId === from)
                .toSorted((a, b) => a.order - b.order)
                .forEach((y, i) => (y.order = i))
            }),
        })),
      { sep: true, label: '' },
      {
        label: 'Delete chapter',
        icon: <Trash />,
        danger: true,
        run: async () => {
          const w = countWords(c.body)
          if (
            await confirmAction(`Delete “${c.title}”?`, {
              message: `${w ? `Its ${fmtNum(w)} words and snapshots go with it.` : 'It is empty.'} You can undo right after.`,
              confirmLabel: 'Delete chapter',
            })
          ) {
            const next = orderedChapters(p).find((x) => x.id !== c.id)
            deleteChapter(c.id)
            if (c.id === activeId && next) go('write', next.id)
          }
        },
      },
    ])

  const volumeMenu = (e: MouseEvent, v: Volume) =>
    menu.open(e, [
      { label: 'Rename volume', icon: <Pencil />, run: () => setRenaming(v.id) },
      { label: 'Add chapter', icon: <FilePlus />, run: () => go('write', addChapter(v.id).id) },
      { sep: true, label: '' },
      {
        label: 'Delete volume',
        icon: <Trash />,
        danger: true,
        run: async () => {
          const n = p.chapters.filter((c) => c.volumeId === v.id).length
          if (
            !(await confirmAction(`Delete ${v.title}?`, {
              message: n
                ? `Its ${n} ${n === 1 ? 'chapter goes' : 'chapters go'} with it. You can undo right after.`
                : 'It has no chapters.',
              confirmLabel: 'Delete volume',
            }))
          )
            return
          update((d) => {
            d.chapters = d.chapters.filter((c) => c.volumeId !== v.id)
            d.volumes = d.volumes.filter((x) => x.id !== v.id)
          })
          undoToast(`Deleted ${v.title}`)
        },
      },
    ])

  // A stable ref to the latest handlers, so unchanged rows skip re-rendering.
  const rowApi = useLatest<RowApi>({
    dragStart: (id) => setDrag({ id }),
    dragOver: (e, id) => {
      if (!drag) return
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      setDrag({ ...drag, over: id, pos: e.clientY < r.top + r.height / 2 ? 'before' : 'after', vol: undefined })
    },
    dragEnd: () => setDrag(null),
    drop,
    menu: chapterMenu,
    pick: (id) => {
      go('write', id)
      onPick()
    },
    rename: (id, title) => {
      if (title !== null) patchChapter(id, { title })
      setRenaming(null)
    },
  })

  return (
    <aside className="tree" aria-label="Chapters">
      <div className="tree-head">
        <span className="section-title" style={{ margin: 0 }}>
          Manuscript
        </span>
        <span className="spacer" />
        <button className="icon-btn sm" title="New volume" onClick={() => addVolume()}>
          <FolderPlus />
        </button>
        <button className="icon-btn sm" title="New chapter" onClick={() => go('write', addChapter().id)}>
          <FilePlus />
        </button>
      </div>
      <div className="tree-list">
        {volumes.map((v) => {
          const list = p.chapters.filter((c) => c.volumeId === v.id).toSorted((a, b) => a.order - b.order)
          const vWords = list.reduce((n, c) => n + wordsOf(c), 0)
          return (
            <div key={v.id} className="vol">
              <div
                className={`vol-head ${drag?.vol === v.id && !drag.over ? 'drop' : ''}`}
                onContextMenu={(e) => volumeMenu(e, v)}
                onDragOver={(e) => {
                  if (!drag) return
                  e.preventDefault()
                  setDrag({ ...drag, vol: v.id, over: undefined })
                }}
                onDrop={drop}
              >
                <button
                  className="icon-btn sm"
                  onClick={() => update((d) => void (d.volumes.find((x) => x.id === v.id)!.collapsed = !v.collapsed))}
                  aria-label={v.collapsed ? 'Expand' : 'Collapse'}
                >
                  {v.collapsed ? <ChevronRight /> : <ChevronDown />}
                </button>
                {renaming === v.id ? (
                  <input
                    className="ghost-input"
                    autoFocus
                    defaultValue={v.title}
                    onBlur={(e) => {
                      update((d) => void (d.volumes.find((x) => x.id === v.id)!.title = e.target.value || v.title))
                      setRenaming(null)
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                ) : (
                  <span className="vol-title truncate grow" onDoubleClick={() => setRenaming(v.id)}>
                    {v.title}
                  </span>
                )}
                <span className="faint tiny">{vWords ? `${(vWords / 1000).toFixed(1)}k` : ''}</span>
                <button
                  className="icon-btn sm vol-add"
                  title="Add chapter to this volume"
                  onClick={() => go('write', addChapter(v.id).id)}
                >
                  <Plus />
                </button>
              </div>
              {!v.collapsed &&
                list.map((c) => (
                  <ChapterRow
                    key={c.id}
                    c={c}
                    active={c.id === activeId}
                    dropPos={drag?.over === c.id ? drag.pos : undefined}
                    dragging={drag?.id === c.id}
                    renaming={renaming === c.id}
                    api={rowApi}
                  />
                ))}
              {!v.collapsed && list.length === 0 && (
                <button className="ch-empty" onClick={() => go('write', addChapter(v.id).id)}>
                  <Plus size={14} /> Add a chapter
                </button>
              )}
            </div>
          )
        })}
      </div>
      <div className="tree-foot faint tiny">Drag to reorder · right-click for options</div>
      {menu.node}
    </aside>
  )
})
