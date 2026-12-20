import { useState } from 'react'
import { Modal } from './Modal'

/** A styled replacement for window.prompt: `ask` resolves to the text, or null if cancelled. */
export function usePrompt() {
  const [state, setState] = useState<{ title: string; value: string; resolve: (v: string | null) => void } | null>(null)
  const ask = (title: string, value = '') =>
    new Promise<string | null>((resolve) => setState({ title, value, resolve }))
  const done = (v: string | null) => {
    state?.resolve(v)
    setState(null)
  }
  const node = state ? (
    <Modal
      title={state.title}
      onClose={() => done(null)}
      footer={
        <>
          <button className="btn btn-ghost" onClick={() => done(null)}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => done(state.value.trim() || null)}>
            Save
          </button>
        </>
      }
    >
      <input
        className="input"
        autoFocus
        aria-label={state.title}
        value={state.value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setState({ ...state, value: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && done(state.value.trim() || null)}
      />
    </Modal>
  ) : null
  return { ask, node }
}
