import { useState } from 'react'
import { Check, Plus, Trash } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { useStore } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { newArc, orderedChapters } from '../../lib/actions'
import type { Arc, Beat } from '../../lib/types'
import { SWATCHES, uid } from '../../lib/util'
import { AutoTextarea, Modal, confirmAction, useMenu } from '../../components/ui'
import { ArcRow } from './ArcRow'

/** Arcs as rows across the chapters, with beats placed where they happen. */
export function Arcs() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const chapters = orderedChapters(p)
  const [edit, setEdit] = useState<{ arcId: string; beatId: string } | null>(null)
  const [drag, setDrag] = useState<{ arcId: string; beatId: string } | null>(null)
  const menu = useMenu()

  const patchArc = (id: string, fn: (a: Arc) => void, tag?: string) =>
    update((d) => {
      const a = d.arcs.find((x) => x.id === id)
      if (a) fn(a as Arc)
    }, tag)

  const addBeat = (arcId: string, chapterId?: string) => {
    const b: Beat = { id: uid('b'), title: '', note: '', chapterId, done: false }
    patchArc(arcId, (a) => void a.beats.push(b))
    setEdit({ arcId, beatId: b.id })
  }

  const moveBeat = (toArc: string, chapterId?: string) => {
    if (!drag) return
    update((d) => {
      const from = d.arcs.find((a) => a.id === drag.arcId)!
      const b = from.beats.find((x) => x.id === drag.beatId)!
      from.beats = from.beats.filter((x) => x.id !== b.id)
      b.chapterId = chapterId
      d.arcs.find((a) => a.id === toArc)!.beats.push(b)
    })
    setDrag(null)
  }

  const editing = edit ? p.arcs.find((a) => a.id === edit.arcId)?.beats.find((b) => b.id === edit.beatId) : undefined
  const cols = chapters.length + 1

  return (
    <>
      {p.arcs.length === 0 ? (
        <div className="panel empty">
          <Spot kind="plot" />
          <h3>Plot your first arc</h3>
          <p>An arc is a storyline that runs across chapters: a character’s growth, a mystery, a war, a romance.</p>
          <button
            className="btn btn-primary"
            onClick={() => update((d) => void d.arcs.push(newArc('Main arc', SWATCHES[0])))}
          >
            <Plus /> New arc
          </button>
        </div>
      ) : (
        <div className="arcs-scroll panel">
          <div className="arcs-grid" style={{ gridTemplateColumns: `220px repeat(${cols}, minmax(150px, 1fr))` }}>
            <div className="arcs-corner" />
            {chapters.map((c, i) => (
              <a key={c.id} className="arcs-ch" href={routeHref('write', c.id)} title={c.synopsis}>
                <span className="faint tiny">{i + 1}</span>
                <span className="truncate">{c.title}</span>
              </a>
            ))}
            <div className="arcs-ch unplaced">
              <span className="truncate faint">Not placed yet</span>
            </div>
            {p.arcs.map((a) => (
              <ArcRow
                key={a.id}
                a={a}
                chapters={chapters}
                drag={drag}
                setDrag={setDrag}
                moveBeat={moveBeat}
                addBeat={addBeat}
                setEdit={setEdit}
                patchArc={patchArc}
                menu={menu}
              />
            ))}
          </div>
        </div>
      )}
      {p.arcs.length > 0 && (
        <button
          className="btn"
          style={{ marginTop: '1rem' }}
          onClick={() =>
            update(
              (d) => void d.arcs.push(newArc(`Arc ${d.arcs.length + 1}`, SWATCHES[d.arcs.length % SWATCHES.length])),
            )
          }
        >
          <Plus /> New arc
        </button>
      )}
      {editing && edit && (
        <Modal
          title="Beat"
          onClose={() => {
            if (!editing.title.trim())
              patchArc(edit.arcId, (a) => void (a.beats = a.beats.filter((b) => b.id !== editing.id)))
            setEdit(null)
          }}
          footer={
            <>
              <button
                className="btn btn-ghost btn-danger"
                onClick={async () => {
                  if (
                    !(await confirmAction('Delete this beat?', {
                      message: editing.title || undefined,
                      confirmLabel: 'Delete beat',
                    }))
                  )
                    return
                  patchArc(edit.arcId, (a) => void (a.beats = a.beats.filter((b) => b.id !== editing.id)))
                  setEdit(null)
                }}
              >
                <Trash /> Delete
              </button>
              <span className="spacer" />
              <button className="btn btn-primary" onClick={() => setEdit(null)}>
                Done
              </button>
            </>
          }
        >
          <div className="field">
            <label className="label">What happens</label>
            <input
              className="input"
              autoFocus
              value={editing.title}
              placeholder="She refuses to burn Tamsin"
              onChange={(e) =>
                patchArc(
                  edit.arcId,
                  (a) => void (a.beats.find((b) => b.id === editing.id)!.title = e.target.value),
                  `beat:${editing.id}`,
                )
              }
              onKeyDown={(e) => e.key === 'Enter' && setEdit(null)}
            />
          </div>
          <div className="field">
            <label className="label">Notes</label>
            <AutoTextarea
              minRows={3}
              value={editing.note}
              onChange={(v) =>
                patchArc(
                  edit.arcId,
                  (a) => void (a.beats.find((b) => b.id === editing.id)!.note = v),
                  `beatnote:${editing.id}`,
                )
              }
              ariaLabel="Notes"
            />
          </div>
          <div className="two">
            <div className="field">
              <label className="label">Chapter</label>
              <select
                className="select"
                value={editing.chapterId ?? ''}
                onChange={(e) =>
                  patchArc(
                    edit.arcId,
                    (a) => void (a.beats.find((b) => b.id === editing.id)!.chapterId = e.target.value || undefined),
                  )
                }
              >
                <option value="">Not placed yet</option>
                {chapters.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {i + 1}. {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label">Written?</label>
              <button
                className={`btn ${editing.done ? 'btn-primary' : ''}`}
                style={{ width: '100%' }}
                onClick={() =>
                  patchArc(edit.arcId, (a) => void (a.beats.find((b) => b.id === editing.id)!.done = !editing.done))
                }
              >
                <Check /> {editing.done ? 'On the page' : 'Mark as written'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {menu.node}
    </>
  )
}
