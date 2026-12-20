import type { CSSProperties } from 'react'
import { Trash } from 'lucide-react'
import type { Chapter, PowerSystem, ProgressEntry } from '../../lib/types'

/** One row of the progression table: chapter, tier, each stat, a note, and remove. */
export function ProgressRow({
  pr,
  sys,
  chapters,
  onPatch,
  onRemove,
}: {
  pr: ProgressEntry
  sys: PowerSystem
  chapters: Chapter[]
  onPatch: (patch: Partial<ProgressEntry>) => void
  onRemove: () => void
}) {
  return (
    <div className="prog-row" role="row">
      <select
        className="select"
        value={pr.chapterId ?? ''}
        onChange={(ev) => onPatch({ chapterId: ev.target.value || undefined })}
        aria-label="Chapter"
      >
        <option value="">Before the story</option>
        {chapters.map((c, i) => (
          <option key={c.id} value={c.id}>
            {i + 1}. {c.title}
          </option>
        ))}
      </select>
      <select
        className="select tier-select"
        style={{ '--t': pr.tier !== undefined ? sys.tiers[pr.tier]?.color : 'transparent' } as CSSProperties}
        value={pr.tier ?? ''}
        onChange={(ev) => onPatch({ tier: ev.target.value === '' ? undefined : Number(ev.target.value) })}
        aria-label="Tier"
      >
        <option value="">{'\u2014'}</option>
        {sys.tiers.map((t, i) => (
          <option key={t.id} value={i}>
            {t.name}
          </option>
        ))}
      </select>
      {sys.stats.map((s) => (
        <input
          key={s}
          className="input num"
          type="number"
          value={pr.stats[s] ?? ''}
          onChange={(ev) =>
            onPatch({ stats: { ...pr.stats, [s]: ev.target.value === '' ? 0 : Number(ev.target.value) } })
          }
          aria-label={s}
        />
      ))}
      <input
        className="input"
        value={pr.note ?? ''}
        placeholder="Breakthrough, injury, loss…"
        onChange={(ev) => onPatch({ note: ev.target.value })}
        aria-label="Note"
      />
      <button className="icon-btn sm" aria-label="Remove entry" onClick={onRemove}>
        <Trash />
      </button>
    </div>
  )
}
