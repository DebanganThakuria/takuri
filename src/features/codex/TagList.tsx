import { useState } from 'react'
import { X } from 'lucide-react'
import { undoToast } from '../../lib/actions'

/** Removable chips plus an input that adds one on Enter. Used for aliases and tags. */
export function TagList({
  values,
  onChange,
  noun,
  placeholder,
  chipClass,
  prefix = '',
  clean = (v) => v,
}: {
  values: string[]
  onChange: (values: string[]) => void
  /** Names the chip in the undo notice, as in "Removed the alias". */
  noun: string
  placeholder: string
  chipClass: string
  /** Shown before each chip's text, such as "#". */
  prefix?: string
  /** Normalises a new entry before it is added. */
  clean?: (v: string) => string
}) {
  const [draft, setDraft] = useState('')
  return (
    <div className="tag-row">
      {values.map((a) => (
        <span key={a} className={chipClass}>
          {prefix || null}
          {a}
          <button
            aria-label={`Remove ${a}`}
            onClick={() => {
              onChange(values.filter((x) => x !== a))
              undoToast(`Removed the ${noun} “${a}”`)
            }}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        className="tag-input"
        placeholder={placeholder}
        value={draft}
        onChange={(ev) => setDraft(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' && draft.trim()) {
            onChange([...values, clean(draft.trim())])
            setDraft('')
          }
        }}
      />
    </div>
  )
}
