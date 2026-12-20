import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, LibraryBig, Plus } from 'lucide-react'
import { useStore } from '../lib/store'
import { go } from '../lib/router'
import { fmtNum, relTime } from '../lib/util'
import { BookCover } from './BookCover'

/** Popover listing every story, for jumping between them without the shelf. */
export function StorySwitcher({ anchor, onClose }: { anchor: DOMRect; onClose: () => void }) {
  const projects = useStore((s) => s.projects)
  const current = useStore((s) => s.project?.id)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (
        ref.current &&
        e.target instanceof Node &&
        !ref.current.contains(e.target) &&
        !(e.target as HTMLElement).closest?.('.rail-logo')
      )
        onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    ref.current?.querySelector<HTMLElement>('.sw-item.on, .sw-item')?.focus()
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  const openStory = async (id: string) => {
    onClose()
    if (id !== current) {
      await useStore.getState().openProject(id)
      go('')
    }
  }
  const toShelf = () => {
    onClose()
    useStore.getState().closeProject()
    window.location.hash = '#/'
  }
  const mobile = window.innerWidth <= 760
  return createPortal(
    <div
      ref={ref}
      className="switcher"
      role="menu"
      style={mobile ? { left: 8, right: 8, bottom: 72 } : { left: anchor.right + 10, top: Math.max(8, anchor.top - 6) }}
    >
      <div className="sw-head">
        <span className="section-title" style={{ margin: 0 }}>
          Your stories
        </span>
      </div>
      <div className="sw-list">
        {projects.slice(0, 8).map((m) => (
          <button
            key={m.id}
            role="menuitem"
            className={`sw-item ${m.id === current ? 'on' : ''}`}
            onClick={() => openStory(m.id)}
          >
            <BookCover seed={m.id} title={m.title} image={m.cover} theme={m.coverTheme} width={34} tilt={false} />
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="sw-title truncate">{m.title}</span>
              <span className="faint tiny truncate">
                {fmtNum(m.words)} words · {relTime(m.updatedAt)}
              </span>
            </span>
            {m.id === current && <Check size={16} className="sw-check" />}
          </button>
        ))}
      </div>
      <div className="sw-foot">
        <button className="btn btn-sm btn-ghost" onClick={toShelf}>
          <LibraryBig /> All stories
        </button>
        <button className="btn btn-sm" onClick={toShelf}>
          <Plus /> New story
        </button>
      </div>
    </div>,
    document.body,
  )
}
