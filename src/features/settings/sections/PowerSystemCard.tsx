import { useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash, X } from 'lucide-react'
import { moveTier, removeTier } from '../../../lib/actions'
import { useStore } from '../../../lib/store'
import type { PowerSystem } from '../../../lib/types'
import { SWATCHES, uid } from '../../../lib/util'
import { confirmAction } from '../../../components/ui'

/** Edits one power system: its name, tiers (ordered, coloured, described) and the stats it tracks. */
export function PowerSystemCard({ sys }: { sys: PowerSystem }) {
  const update = useStore((s) => s.update)
  const patchSys = (fn: (s: PowerSystem) => void, tag?: string) =>
    update((d) => {
      const s = d.powerSystems.find((x) => x.id === sys.id)
      if (s) fn(s as PowerSystem)
    }, tag)
  const [statDraft, setStatDraft] = useState('')
  return (
    <div className="psys">
      <div className="row">
        <input
          className="input psys-name"
          value={sys.name}
          onChange={(e) => patchSys((s) => void (s.name = e.target.value), `psn:${sys.id}`)}
          aria-label="System name"
        />
        <span className="spacer" />
        <button
          className="btn btn-sm btn-ghost btn-danger"
          onClick={async () => {
            if (
              !(await confirmAction(`Delete the power system “${sys.name}”?`, {
                message: 'Characters keep their notes and stats, but lose their tier history.',
                confirmLabel: 'Delete system',
              }))
            )
              return
            update((d) => {
              d.powerSystems = d.powerSystems.filter((x) => x.id !== sys.id)
              for (const e of d.entities) if (e.powerSystemId === sys.id) e.powerSystemId = undefined
            })
          }}
        >
          <Trash /> Delete
        </button>
      </div>
      <div className="label" style={{ marginTop: '0.9rem' }}>
        Tiers, lowest first
      </div>
      <div className="tiers">
        {sys.tiers.map((t, i) => (
          <div key={t.id} className="tier-row" style={{ '--t': t.color } as CSSProperties}>
            <span className="tier-n">{i + 1}</span>
            <button
              className="tier-color"
              aria-label="Cycle colour"
              onClick={() =>
                patchSys((s) => void (s.tiers[i].color = SWATCHES[(SWATCHES.indexOf(t.color) + 1) % SWATCHES.length]))
              }
            />
            <input
              className="input tier-name"
              value={t.name}
              onChange={(e) => patchSys((s) => void (s.tiers[i].name = e.target.value), `tn:${t.id}`)}
              aria-label="Tier name"
            />
            <input
              className="input"
              value={t.description}
              placeholder="What can someone at this tier do?"
              onChange={(e) => patchSys((s) => void (s.tiers[i].description = e.target.value), `td:${t.id}`)}
              aria-label="Tier description"
            />
            <button
              className="icon-btn sm"
              disabled={i === 0}
              aria-label="Move up"
              onClick={() => update((d) => moveTier(d, sys.id, i, i - 1))}
            >
              <ArrowUp />
            </button>
            <button
              className="icon-btn sm"
              disabled={i === sys.tiers.length - 1}
              aria-label="Move down"
              onClick={() => update((d) => moveTier(d, sys.id, i, i + 1))}
            >
              <ArrowDown />
            </button>
            <button
              className="icon-btn sm"
              aria-label="Remove tier"
              onClick={async () => {
                if (
                  await confirmAction(`Remove the tier “${t.name}”?`, {
                    message: 'Progress entries at this tier lose their tier.',
                    confirmLabel: 'Remove tier',
                  })
                )
                  update((d) => removeTier(d, sys.id, i))
              }}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <button
        className="btn btn-sm"
        onClick={() =>
          patchSys(
            (s) =>
              void s.tiers.push({
                id: uid('t'),
                name: `Tier ${s.tiers.length + 1}`,
                color: SWATCHES[s.tiers.length % SWATCHES.length],
                description: '',
              }),
          )
        }
      >
        <Plus /> Add tier
      </button>
      <div className="label" style={{ marginTop: '1.1rem' }}>
        Stats tracked
      </div>
      <div className="tag-row">
        {sys.stats.map((st) => (
          <span key={st} className="tag on">
            {st}
            <button
              aria-label={`Remove ${st}`}
              onClick={async () => {
                if (
                  await confirmAction(`Remove the stat “${st}”?`, {
                    message: 'Characters stop tracking it in their progression. You can undo right after.',
                    confirmLabel: 'Remove stat',
                  })
                )
                  patchSys((s) => void (s.stats = s.stats.filter((x) => x !== st)))
              }}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          className="tag-input"
          placeholder="Add stat…"
          value={statDraft}
          onChange={(e) => setStatDraft(e.target.value)}
          onKeyDown={(e) => {
            const v = statDraft.trim()
            if (e.key === 'Enter' && v && !sys.stats.includes(v)) {
              patchSys((s) => void s.stats.push(v))
              setStatDraft('')
            }
          }}
        />
      </div>
    </div>
  )
}
