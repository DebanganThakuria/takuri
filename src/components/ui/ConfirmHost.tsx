import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { settleConfirm, useConfirmStore, type ConfirmRequest } from './confirm'

/** How long an unprompted dialog ignores answers: a click or key already on its way was not meant for it. */
export const ARM_MS = 600

/**
 * One dialog. Asked for, it offers its confirm button to Enter. Unprompted, it takes the keyboard without
 * choosing a button, is deaf for a moment and is not dismissed by a click beside it.
 */
function ConfirmDialog({ req }: { req: ConfirmRequest }) {
  const dialog = useRef<HTMLDivElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const [armed, setArmed] = useState(!req.unprompted)
  useEffect(() => {
    if (!req.unprompted) {
      confirmButton.current?.focus()
      return
    }
    const before = document.activeElement
    dialog.current?.focus()
    const timer = setTimeout(() => setArmed(true), ARM_MS)
    return () => {
      clearTimeout(timer)
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [req])
  useEffect(() => {
    // Capture Escape before any dialog underneath sees it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (armed) settleConfirm(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [armed])
  return (
    <div
      className="overlay confirm-overlay"
      onMouseDown={(e) => !req.unprompted && e.target === e.currentTarget && settleConfirm(false)}
    >
      <div
        ref={dialog}
        className="modal confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={req.message ? 'confirm-message' : undefined}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2 id="confirm-title" className="display" style={{ fontSize: '1.25rem' }}>
            {req.title}
          </h2>
        </div>
        {req.message && (
          <div id="confirm-message" className="modal-body muted">
            {req.message}
          </div>
        )}
        <div className="modal-foot">
          <button className="btn btn-ghost" disabled={!armed} onClick={() => settleConfirm(false)}>
            Cancel
          </button>
          <button
            ref={confirmButton}
            className={req.tone === 'primary' ? 'btn btn-primary' : 'btn btn-danger-solid'}
            disabled={!armed}
            onClick={() => settleConfirm(true)}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Renders the dialog for confirmAction and askUnprompted. Mount once, at the root. */
export function ConfirmHost() {
  const req = useConfirmStore((s) => s.req)
  return req ? createPortal(<ConfirmDialog key={req.id} req={req} />, document.body) : null
}
