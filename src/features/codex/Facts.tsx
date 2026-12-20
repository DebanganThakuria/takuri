import { X } from 'lucide-react'
import { patchEntity } from '../../lib/actions'
import type { Entity, EntityKind } from '../../lib/types'
import { AutoTextarea, confirmAction } from '../../components/ui'

const FACT_PRESETS: Record<EntityKind, string[]> = {
  character: ['Age', 'Species', 'Appearance', 'Wants', 'Fears', 'Secret', 'Voice', 'Weapon'],
  location: ['Climate', 'Population', 'Ruler', 'Known for', 'Danger'],
  item: ['Origin', 'Power', 'Cost', 'Current owner'],
  faction: ['Leader', 'Goal', 'Headquarters', 'Symbol', 'Size'],
  lore: ['Origin', 'Rule', 'Exception', 'Who knows'],
}

/** Editable label and value pairs, with suggested labels for the entry's kind. */
export function Facts({ e }: { e: Entity }) {
  const setFields = (fields: Entity['fields']) => patchEntity(e.id, { fields }, `facts:${e.id}`)
  const unused = FACT_PRESETS[e.kind].filter((k) => !e.fields.some((f) => f.key === k))
  return (
    <div className="facts-edit">
      {e.fields.map((f, i) => (
        <div key={i} className="fact-row">
          <input
            className="fact-key"
            value={f.key}
            placeholder="Label"
            aria-label="Fact label"
            onChange={(ev) => setFields(e.fields.map((x, j) => (j === i ? { ...x, key: ev.target.value } : x)))}
          />
          <AutoTextarea
            className="fact-val"
            value={f.value}
            placeholder="…"
            ariaLabel={f.key || 'Fact value'}
            onChange={(v) => setFields(e.fields.map((x, j) => (j === i ? { ...x, value: v } : x)))}
          />
          <button
            className="icon-btn sm"
            aria-label="Remove fact"
            onClick={async () => {
              if (!f.key && !f.value) return setFields(e.fields.filter((_, j) => j !== i))
              if (await confirmAction(`Remove “${f.key || 'this fact'}”?`, { confirmLabel: 'Remove' }))
                setFields(e.fields.filter((_, j) => j !== i))
            }}
          >
            <X />
          </button>
        </div>
      ))}
      <div className="tag-row" style={{ marginTop: '0.5rem' }}>
        {unused.slice(0, 6).map((k) => (
          <button key={k} className="tag" onClick={() => setFields([...e.fields, { key: k, value: '' }])}>
            + {k}
          </button>
        ))}
        <button className="tag" onClick={() => setFields([...e.fields, { key: '', value: '' }])}>
          + Custom
        </button>
      </div>
    </div>
  )
}
