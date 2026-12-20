import { CircleCheck, TriangleAlert } from 'lucide-react'
import { useStore } from '../../lib/store'

/** The stack of transient notices, each with an optional action such as Undo. */
export function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div className={`toast ${t.tone ?? ''}`} key={t.id} role="status">
          {t.tone === 'success' && <CircleCheck size={17} />}
          {t.tone === 'warn' && <TriangleAlert size={17} />}
          <span>{t.text}</span>
          {t.action ? (
            <button
              onClick={() => {
                t.action!.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          ) : (
            <span style={{ width: 6 }} />
          )}
        </div>
      ))}
    </div>
  )
}
