import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { settleConfirm, useConfirmStore } from './confirm'

/** Renders the dialog for confirmAction. Mount once, at the root. */
export function ConfirmHost() {
  const req = useConfirmStore((s) => s.req)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!req) return
    btn.current?.focus()
    // Capture Escape before any dialog underneath sees it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      e.preventDefault()
      settleConfirm(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [req])
  if (!req) return null
  return createPortal(
    <div className="overlay confirm-overlay" onMouseDown={(e) => e.target === e.currentTarget && settleConfirm(false)}>
      <div className="modal confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="modal-head">
          <h2 id="confirm-title" className="display" style={{ fontSize: '1.25rem' }}>
            {req.title}
          </h2>
        </div>
        {req.message && <div className="modal-body muted">{req.message}</div>}
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => settleConfirm(false)}>
            Cancel
          </button>
          <button
            ref={btn}
            className={req.tone === 'primary' ? 'btn btn-primary' : 'btn btn-danger-solid'}
            onClick={() => settleConfirm(true)}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
