import { useState } from 'react'
import { Plus, Sprout, X } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { useStore } from '../../lib/store'
import { newPlant, orderedChapters, undoToast } from '../../lib/actions'
import type { Plant } from '../../lib/types'
import { plural } from '../../lib/util'
import { AutoTextarea, InlineText, confirmAction } from '../../components/ui'
import { IMPORTANCE } from './importance'
import { PlantArcs } from './PlantArcs'

/** Foreshadowing: each plant, the chapter it is planted and paid off in, and an arc chart. */
export function Plants() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const chapters = orderedChapters(p)
  const [hover, setHover] = useState<string | null>(null)
  const patch = (id: string, x: Partial<Plant>, tag?: string) =>
    update(
      (d) => {
        const pl = d.plants.find((y) => y.id === id)
        if (pl) Object.assign(pl, x)
      },
      tag ?? `plant:${id}:${Object.keys(x).join()}`,
    )

  const unpaid = p.plants.filter((x) => !x.paidIn).length

  return (
    <div className="plants">
      {chapters.length > 0 && p.plants.length > 0 && (
        <PlantArcs p={p} chapters={chapters} hover={hover} setHover={setHover} />
      )}
      <div className="row" style={{ margin: '1.2rem 0 0.8rem' }}>
        <h3 className="section-title" style={{ margin: 0 }}>
          <Sprout size={14} /> {plural(p.plants.length, 'plant')}
          {unpaid > 0 && (
            <span className="chip" style={{ color: 'var(--accent)' }}>
              {unpaid} waiting
            </span>
          )}
        </h3>
        <span className="spacer" />
        <button
          className="btn btn-primary btn-sm"
          onClick={() => update((d) => void d.plants.push(newPlant('A detail that will matter later')))}
        >
          <Plus /> Plant something
        </button>
      </div>
      {p.plants.length === 0 && (
        <div className="panel empty">
          <Spot kind="plot" />
          <h3>Nothing planted yet</h3>
          <p>
            Note every Chekhov’s gun, prophecy and odd detail here, with where you planted it. Takuri reminds you until
            it pays off.
          </p>
        </div>
      )}
      <div className="plant-list">
        {p.plants.map((pl) => {
          const status = pl.paidIn ? 'paid' : pl.plantedIn ? 'waiting' : 'idea'
          return (
            <div
              key={pl.id}
              className={`plant panel ${status} ${hover === pl.id ? 'hl' : ''}`}
              onMouseEnter={() => setHover(pl.id)}
              onMouseLeave={() => setHover(null)}
            >
              <div className="row">
                <span className={`plant-dot ${status}`} />
                <InlineText
                  className="ghost-input plant-title"
                  value={pl.title}
                  onChange={(v) => patch(pl.id, { title: v }, `pt:${pl.id}`)}
                  ariaLabel="Plant"
                />
                <select
                  className="select imp"
                  value={pl.importance}
                  onChange={(e) => patch(pl.id, { importance: e.target.value as Plant['importance'] })}
                  aria-label="Importance"
                >
                  {Object.entries(IMPORTANCE).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-btn sm"
                  aria-label="Delete"
                  onClick={async () => {
                    if (!(await confirmAction(`Delete “${pl.title}”?`, { message: 'You can undo right after.' })))
                      return
                    update((d) => void (d.plants = d.plants.filter((x) => x.id !== pl.id)))
                    undoToast('Deleted plant')
                  }}
                >
                  <X />
                </button>
              </div>
              <AutoTextarea
                className="plant-note"
                value={pl.note}
                placeholder="How will it pay off?"
                onChange={(v) => patch(pl.id, { note: v }, `pn:${pl.id}`)}
                ariaLabel="Notes"
              />
              <div className="plant-chapters">
                <label>
                  <span className="faint tiny">Planted in</span>
                  <select
                    className="select"
                    value={pl.plantedIn ?? ''}
                    onChange={(e) => patch(pl.id, { plantedIn: e.target.value || undefined })}
                  >
                    <option value="">Not yet</option>
                    {chapters.map((c, i) => (
                      <option key={c.id} value={c.id}>
                        {i + 1}. {c.title}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="plant-arrow">→</span>
                <label>
                  <span className="faint tiny">Paid off in</span>
                  <select
                    className="select"
                    value={pl.paidIn ?? ''}
                    onChange={(e) => patch(pl.id, { paidIn: e.target.value || undefined })}
                  >
                    <option value="">Not yet</option>
                    {chapters.map((c, i) => (
                      <option key={c.id} value={c.id}>
                        {i + 1}. {c.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
