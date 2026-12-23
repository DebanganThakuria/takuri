import { MapPin, Plus, Trash } from 'lucide-react'
import { useStore } from '../../lib/store'
import { patchEntity } from '../../lib/actions'
import { KIND_META, orderedChapters } from '../../lib/model'
import { routeHref } from '../../lib/router'
import { historyInOrder } from '../../lib/tracking'
import { ENTITY_KINDS, type Chapter, type Entity, type EntityKind, type HistoryRecord } from '../../lib/types'
import { uid } from '../../lib/util'
import { confirmAction } from '../../components/ui'

/** The value of the holder list that stands for a lost item; no record has this id. */
const LOST = ':lost'

/** The kinds that can hold an item, a location meaning it lies there. */
const HOLDERS: readonly EntityKind[] = ENTITY_KINDS.filter((k) => k !== 'item' && k !== 'lore')

/** The place a character is in, or the holder of an item, as one choice. */
function TargetPicker({
  item,
  record,
  onPatch,
}: {
  item: boolean
  record: HistoryRecord
  onPatch: (patch: Partial<HistoryRecord>) => void
}) {
  const entities = useStore((s) => s.project!.entities)
  const id = item ? record.holderId : record.placeId
  const value = item && record.lost ? LOST : (id ?? '')
  const options = (kind: EntityKind) =>
    entities
      .filter((e) => e.kind === kind)
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .map((e) => (
        <option key={e.id} value={e.id}>
          {e.name}
        </option>
      ))
  return (
    <select
      className="select"
      aria-label={item ? 'Holder' : 'Place'}
      value={value}
      onChange={({ target }) => {
        const chosen = target.value
        if (!item) onPatch({ placeId: chosen || undefined })
        else if (chosen === LOST) onPatch({ holderId: undefined, lost: true })
        else onPatch({ holderId: chosen || undefined, lost: undefined })
      }}
    >
      <option value="">{item ? 'Holder not known' : 'Place not known'}</option>
      {item && <option value={LOST}>Lost</option>}
      {id && !entities.some((e) => e.id === id) && <option value={id}>No longer in the codex</option>}
      {item
        ? HOLDERS.map((kind) => (
            <optgroup key={kind} label={KIND_META[kind].plural}>
              {options(kind)}
            </optgroup>
          ))
        : options('location')}
    </select>
  )
}

/** One record: from which chapter, where or who, an optional date and note, and remove. */
function RecordRow({
  item,
  record,
  chapters,
  unit,
  onPatch,
  onRemove,
}: {
  item: boolean
  record: HistoryRecord
  chapters: Chapter[]
  unit: string
  onPatch: (patch: Partial<HistoryRecord>) => void
  onRemove: () => void
}) {
  const orphaned = !chapters.some((c) => c.id === record.chapterId)
  return (
    <li className={orphaned ? 'hist-row orphaned' : 'hist-row'}>
      <select
        className="select"
        aria-label="From chapter"
        value={record.chapterId ?? ''}
        onChange={({ target }) => onPatch({ chapterId: target.value || undefined })}
      >
        {orphaned && (
          <option value={record.chapterId ?? ''}>{record.chapterId ? 'A deleted chapter' : 'No chapter'}</option>
        )}
        {chapters.map((c, i) => (
          <option key={c.id} value={c.id}>
            From {i + 1}. {c.title}
          </option>
        ))}
      </select>
      <TargetPicker item={item} record={record} onPatch={onPatch} />
      <input
        className="input"
        type="number"
        step="any"
        aria-label={`Story date (${unit})`}
        placeholder={unit}
        value={record.date ?? ''}
        onChange={({ target }) => onPatch({ date: target.value === '' ? undefined : Number(target.value) })}
      />
      <input
        className="input"
        aria-label="Note"
        placeholder={item ? 'Given, stolen, found…' : 'Why they went…'}
        value={record.note ?? ''}
        onChange={({ target }) => onPatch({ note: target.value || undefined })}
      />
      <button className="icon-btn sm" aria-label="Remove record" title="Remove record" onClick={onRemove}>
        <Trash />
      </button>
    </li>
  )
}

/** A character's whereabouts or an item's holders, in reading order, edited in place. */
export function History({ e }: { e: Entity }) {
  const p = useStore((s) => s.project)!
  const item = e.kind === 'item'
  const chapters = orderedChapters(p)
  const rows = historyInOrder(p, e)

  const save = (history: HistoryRecord[], tag: string) => patchEntity(e.id, { history }, tag)
  const add = () => {
    const last = rows.findLast((r) => r.position !== undefined)?.position
    const chapter = chapters[Math.min((last ?? -1) + 1, chapters.length - 1)]
    save([...e.history, { id: uid('hs'), chapterId: chapter.id }], `history:add:${e.id}`)
  }

  return (
    <section className="panel hist">
      <div className="hist-head">
        <p className="muted small grow">
          {item
            ? `Who has ${e.name}, from which chapter on. While a character holds it, it is wherever they are.`
            : `Where ${e.name} is, from which chapter on.`}
        </p>
        <a className="btn btn-sm" href={routeHref('codex', 'where')}>
          <MapPin /> Where is everyone
        </a>
      </div>
      {rows.length > 0 && (
        <ul className="hist-list">
          {rows.map(({ record }) => (
            <RecordRow
              key={record.id}
              item={item}
              record={record}
              chapters={chapters}
              unit={p.calendar.unit}
              onPatch={(patch) =>
                save(
                  e.history.map((r) => (r.id === record.id ? { ...r, ...patch } : r)),
                  `history:${record.id}:${Object.keys(patch).join(',')}`,
                )
              }
              onRemove={async () => {
                if (await confirmAction('Remove this record?', { confirmLabel: 'Remove' }))
                  save(
                    e.history.filter((r) => r.id !== record.id),
                    `history:remove:${record.id}`,
                  )
              }}
            />
          ))}
        </ul>
      )}
      <button className="btn btn-sm" disabled={!chapters.length} onClick={add}>
        <Plus /> {item ? 'Record a hand-over' : 'Record a move'}
      </button>
    </section>
  )
}
