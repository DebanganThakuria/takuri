import { useMemo, useState, type CSSProperties } from 'react'
import { Plus, TrendingUp } from 'lucide-react'
import { useStore } from '../../lib/store'
import { patchEntity, orderedChapters, defaultPowerSystem } from '../../lib/actions'
import type { Entity, ProgressEntry } from '../../lib/types'
import { uid } from '../../lib/util'
import { Avatar, confirmAction } from '../../components/ui'
import { routeHref } from '../../lib/router'
import { ProgressionChart } from './ProgressionChart'
import { ProgressRow } from './ProgressRow'
import { STAT_COLORS, sortEntries } from './progressionData'

/** A character's power-system tiers and stats over the chapters: chart, comparison and editable table. */
export function Progression({ e }: { e: Entity }) {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const chapters = orderedChapters(p)
  const entries = useMemo(() => sortEntries(p, e.progression), [p, e.progression])
  const [compare, setCompare] = useState<string[]>([])
  const [hidden, setHidden] = useState<string[]>([])

  if (!p.powerSystems.length) {
    return (
      <div className="panel empty">
        <TrendingUp size={28} color="var(--accent)" />
        <h3>Track how {e.name} grows</h3>
        <p>
          Set up a power system (cultivation realms, levels, ranks, magic tiers) and record where {e.name} stands
          chapter by chapter. Takuri charts it and keeps you consistent.
        </p>
        <button
          className="btn btn-primary"
          onClick={() => {
            const ps = defaultPowerSystem()
            update((d) => {
              d.powerSystems.push(ps)
              const x = d.entities.find((y) => y.id === e.id)!
              x.powerSystemId = ps.id
            })
          }}
        >
          <Plus /> Create a power system
        </button>
        <a className="small" href={routeHref('settings', 'world')}>
          Or design one in Settings
        </a>
      </div>
    )
  }

  const setEntries = (list: ProgressEntry[], tag = `prog:${e.id}`) => patchEntity(e.id, { progression: list }, tag)
  const patchEntry = (id: string, patch: Partial<ProgressEntry>) =>
    setEntries(e.progression.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  const addEntry = () => {
    const last = entries[entries.length - 1]
    const lastIdx = last?.chapterId ? chapters.findIndex((c) => c.id === last.chapterId) : -1
    const nextCh = chapters[lastIdx + 1] ?? chapters[chapters.length - 1]
    setEntries([
      ...e.progression,
      {
        id: uid('pr'),
        chapterId: nextCh?.id,
        tier: last?.tier ?? 0,
        stats: { ...(last?.stats ?? Object.fromEntries((sys?.stats ?? []).map((s) => [s, 1]))) },
      },
    ])
  }

  const others = p.entities.filter(
    (x) => x.kind === 'character' && x.id !== e.id && x.powerSystemId === e.powerSystemId && x.progression.length,
  )

  return (
    <div className="prog">
      <div className="prog-head row">
        <label className="label" style={{ margin: 0 }} htmlFor="ps">
          Power system
        </label>
        <select
          id="ps"
          className="select"
          style={{ width: 'auto' }}
          value={e.powerSystemId ?? ''}
          onChange={(ev) => patchEntity(e.id, { powerSystemId: ev.target.value || undefined })}
        >
          <option value="">None</option>
          {p.powerSystems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <a className="small" href={routeHref('settings', 'world')}>
          Edit systems
        </a>
        <span className="spacer" />
        {others.length > 0 && (
          <div className="row tag-row">
            <span className="faint small">Compare with</span>
            {others.map((o) => (
              <button
                key={o.id}
                className={`tag ${compare.includes(o.id) ? 'on' : ''}`}
                onClick={() =>
                  setCompare(compare.includes(o.id) ? compare.filter((x) => x !== o.id) : [...compare, o.id])
                }
              >
                <Avatar entity={o} size={16} radius={5} /> {o.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {sys ? (
        <>
          <section className="panel prog-chart-panel">
            <ProgressionChart
              p={p}
              sys={sys}
              e={e}
              entries={entries}
              compare={compare.map((id) => p.entities.find((x) => x.id === id)!).filter(Boolean)}
              hidden={hidden}
            />
            <div className="prog-legend">
              {sys.stats.map((s, i) => (
                <button
                  key={s}
                  className={`legend-item ${hidden.includes(s) ? 'off' : ''}`}
                  onClick={() => setHidden(hidden.includes(s) ? hidden.filter((x) => x !== s) : [...hidden, s])}
                >
                  <i style={{ background: STAT_COLORS[i % STAT_COLORS.length] }} /> {s}
                </button>
              ))}
              <span className="legend-item">
                <i style={{ background: e.color, height: 4 }} /> {sys.name} tier
              </span>
            </div>
          </section>
          <section className="panel prog-table-panel">
            <div className="prog-table" role="table" style={{ '--stats': sys.stats.length } as CSSProperties}>
              <div className="prog-row head" role="row">
                <span>Chapter</span>
                <span>Tier</span>
                {sys.stats.map((s) => (
                  <span key={s} className="num">
                    {s}
                  </span>
                ))}
                <span>What changed</span>
                <span />
              </div>
              {entries.map((pr) => (
                <ProgressRow
                  key={pr.id}
                  pr={pr}
                  sys={sys}
                  chapters={chapters}
                  onPatch={(patch) => patchEntry(pr.id, patch)}
                  onRemove={async () => {
                    if (await confirmAction('Remove this progress entry?', { confirmLabel: 'Remove' }))
                      setEntries(
                        e.progression.filter((x) => x.id !== pr.id),
                        'prog-del',
                      )
                  }}
                />
              ))}
            </div>
            <button className="btn btn-sm" style={{ marginTop: '0.8rem' }} onClick={addEntry}>
              <Plus /> Record progress
            </button>
          </section>
        </>
      ) : (
        <p className="muted">Choose a power system above to start tracking.</p>
      )}
    </div>
  )
}
