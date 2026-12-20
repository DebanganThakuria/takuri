import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLatest } from '../../lib/hooks'

/** One entry in a context menu; `sep` makes it a divider. */
export interface MenuItem {
  label: string
  icon?: ReactNode
  run?: () => void
  danger?: boolean
  sep?: boolean
  /** Shown greyed out, with the reason as a tooltip. */
  disabled?: string
}

/** A context menu at a point, kept inside the window; closes on any outside press, Escape or blur. */
export function Menu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({
      x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
    })
  }, [x, y])
  const closeRef = useLatest(onClose)
  useEffect(() => {
    const onPointer = (e: Event) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return
      closeRef.current()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    const onBlur = () => closeRef.current()
    // Wait a tick so the click that opened the menu does not close it.
    const timer = setTimeout(() => {
      window.addEventListener('pointerdown', onPointer)
      window.addEventListener('keydown', onKey)
      window.addEventListener('blur', onBlur)
    })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
    }
  }, [closeRef])
  return createPortal(
    <div className="menu" ref={ref} style={{ left: pos.x, top: pos.y }} role="menu">
      {items.map((it, i) =>
        it.sep ? (
          <div className="sep" key={i} />
        ) : (
          <button
            key={i}
            role="menuitem"
            className={it.danger ? 'danger' : ''}
            disabled={!!it.disabled}
            title={it.disabled}
            onClick={() => {
              onClose()
              it.run?.()
            }}
          >
            {it.icon}
            {it.label}
          </button>
        ),
      )}
    </div>,
    document.body,
  )
}
