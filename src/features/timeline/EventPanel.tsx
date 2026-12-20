import { useState } from 'react'
import { FileText, Plus, Trash, X } from 'lucide-react'
import { useStore } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { orderedChapters, undoToast, KIND_META } from '../../lib/actions'
import type { Project, TimelineEvent } from '../../lib/types'
import { Avatar, AutoTextarea, Swatches, confirmAction } from '../../components/ui'

/** Side panel editing the selected event: title, time, summary, thread, chapter, people, colour. */
export function EventPanel({ ev, p, onClose }: { ev: TimelineEvent; p: Project; onClose: () => void }) {
  const update = useStore((s) => s.update)
  const patch = (x: Partial<TimelineEvent>, tag?: string) =>
    update(
      (d) => {
        const e = d.events.find((y) => y.id === ev.id)
        if (e) Object.assign(e, x)
      },
      tag ?? `event:${ev.id}:${Object.keys(x).join()}`,
    )
  const [adding, setAdding] = useState(false)
  const people = ev.entityIds.map((id) => p.entities.find((e) => e.id === id)).filter(Boolean)
  return (
    <aside className="tl-panel panel" aria-label="Edit event">
      <div className="row">
        <textarea
          className="ghost-input tl-panel-title"
          rows={1}
          value={ev.title}
          onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
          aria-label="Event title"
          autoFocus={ev.title === 'New event'}
          onFocus={(e) => ev.title === 'New event' && e.target.select()}
        />
        <button className="icon-btn sm" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </div>
      <div className="two">
        <div className="field">
          <label className="label">{p.calendar.unit} (start)</label>
          <input
            className="input"
            type="number"
            step="any"
            value={ev.start}
            onChange={(e) => patch({ start: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label className="label">End (optional)</label>
          <input
            className="input"
            type="number"
            step="any"
            value={ev.end ?? ''}
            placeholder="Moment"
            onChange={(e) => patch({ end: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="field">
        <label className="label">What happens</label>
        <AutoTextarea
          minRows={2}
          value={ev.summary}
          placeholder="A sentence is enough."
          onChange={(v) => patch({ summary: v })}
          ariaLabel="Summary"
        />
      </div>
      <div className="two">
        <div className="field">
          <label className="label">Thread</label>
          <select className="select" value={ev.laneId} onChange={(e) => patch({ laneId: e.target.value })}>
            {p.lanes.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="label">Shown in chapter</label>
          <select
            className="select"
            value={ev.chapterId ?? ''}
            onChange={(e) => patch({ chapterId: e.target.value || undefined })}
          >
            <option value="">Not shown / offstage</option>
            {orderedChapters(p).map((c, i) => (
              <option key={c.id} value={c.id}>
                {i + 1}. {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label className="label">Who is involved</label>
        <div className="row" style={{ flexWrap: 'wrap', gap: '0.35rem' }}>
          {people.map((e) => (
            <span key={e!.id} className="chip person-chip">
              <Avatar entity={e!} size={16} radius={5} />
              {e!.name}
              <button
                aria-label={`Remove ${e!.name}`}
                onClick={() => {
                  patch({ entityIds: ev.entityIds.filter((x) => x !== e!.id) })
                  undoToast(`Removed ${e!.name} from this event`)
                }}
              >
                <X size={11} />
              </button>
            </span>
          ))}
          {adding ? (
            <select
              className="select"
              autoFocus
              style={{ height: '1.9rem', width: 'auto' }}
              value=""
              onBlur={() => setAdding(false)}
              onChange={(e) => {
                if (e.target.value) patch({ entityIds: [...ev.entityIds, e.target.value] })
                setAdding(false)
              }}
            >
              <option value="">Choose…</option>
              {p.entities
                .filter((e) => !ev.entityIds.includes(e.id))
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({KIND_META[e.kind].label})
                  </option>
                ))}
            </select>
          ) : (
            <button className="btn btn-sm btn-ghost" onClick={() => setAdding(true)}>
              <Plus /> Add
            </button>
          )}
        </div>
      </div>
      <div className="field">
        <label className="label">Colour</label>
        <Swatches value={ev.color} onChange={(c) => patch({ color: c })} />
      </div>
      <div className="row">
        {ev.chapterId && (
          <a className="btn btn-sm" href={routeHref('write', ev.chapterId)}>
            <FileText /> Open chapter
          </a>
        )}
        <span className="spacer" />
        <button
          className="btn btn-sm btn-ghost btn-danger"
          onClick={async () => {
            if (
              !(await confirmAction(`Delete “${ev.title}”?`, {
                message: 'You can undo right after.',
                confirmLabel: 'Delete event',
              }))
            )
              return
            update((d) => void (d.events = d.events.filter((x) => x.id !== ev.id)))
            onClose()
            undoToast(`Deleted ${ev.title}`)
          }}
        >
          <Trash /> Delete
        </button>
      </div>
    </aside>
  )
}
