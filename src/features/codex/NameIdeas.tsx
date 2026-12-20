import { useState } from 'react'
import { Dice5 } from 'lucide-react'
import { KIND_META } from '../../lib/actions'
import type { EntityKind } from '../../lib/types'
import { Modal } from '../../components/ui'
import { NAME_STYLES, generateNames, type NameStyle } from '../../lib/names'

/** Rolls names in a chosen style; clicking one uses it. */
export function NameIdeas({
  kind,
  onClose,
  onUse,
}: {
  kind: EntityKind
  onClose: () => void
  onUse: (n: string) => void
}) {
  const [style, setStyle] = useState<NameStyle>('ember')
  const place = kind === 'location'
  const [names, setNames] = useState(() => generateNames('ember', 15, place ? 'place' : 'person'))
  const roll = (s = style) => setNames(generateNames(s, 15, place ? 'place' : 'person'))
  return (
    <Modal
      title="Name ideas"
      onClose={onClose}
      footer={
        <>
          <span className="faint small grow">
            Click a name to create a {KIND_META[kind].label.toLowerCase()} with it.
          </span>
          <button className="btn btn-primary" onClick={() => roll()}>
            <Dice5 /> Roll again
          </button>
        </>
      }
    >
      <div className="name-styles">
        {(Object.keys(NAME_STYLES) as NameStyle[]).map((s) => (
          <button
            key={s}
            className={`tag ${style === s ? 'on' : ''}`}
            onClick={() => {
              setStyle(s)
              roll(s)
            }}
          >
            {NAME_STYLES[s].label}
          </button>
        ))}
      </div>
      <div className="name-grid">
        {names.map((n) => (
          <button
            key={n}
            className="name-pill"
            onClick={() => {
              onClose()
              onUse(n)
            }}
          >
            {n}
          </button>
        ))}
      </div>
    </Modal>
  )
}
