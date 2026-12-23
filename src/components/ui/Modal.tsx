import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A dialog over a dimmed page; Escape or a click on the backdrop closes it. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  width,
}: {
  title?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  const titleId = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        style={width ? { width: `min(${width}px, 100%)` } : undefined}
      >
        {title && (
          <div className="modal-head">
            <h2 id={titleId} className="display" style={{ fontSize: '1.35rem' }}>
              {title}
            </h2>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
