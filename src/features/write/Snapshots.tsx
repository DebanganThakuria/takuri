import { useState } from 'react'
import { Camera, RotateCcw, Trash } from 'lucide-react'
import { useStore } from '../../lib/store'
import { setChapterBody, takeSnapshot } from '../../lib/actions'
import type { Chapter } from '../../lib/types'
import { countWords, fmtNum } from '../../lib/util'
import { renderMarkdown } from '../../lib/md'
import { Modal, confirmAction } from '../../components/ui'

/** A chapter's saved versions: take one, read one, restore or delete it. */
export function Snapshots({ ch }: { ch: Chapter }) {
  const [view, setView] = useState<string | null>(null)
  const snap = ch.snapshots.find((s) => s.id === view)
  return (
    <>
      <button className="btn" style={{ width: '100%' }} onClick={() => takeSnapshot(ch.id, 'Manual snapshot')}>
        <Camera /> Take snapshot now
      </button>
      <p className="faint tiny" style={{ margin: '0.5rem 0 1rem' }}>
        A snapshot saves this chapter as it is, so you can try a risky rewrite and come back.
      </p>
      {ch.snapshots.length === 0 && <p className="muted small">No snapshots yet.</p>}
      {ch.snapshots.map((s) => (
        <button key={s.id} className="snap-row" onClick={() => setView(s.id)}>
          <span className="grow">
            <strong className="small">
              {new Date(s.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </strong>
            <span className="faint tiny block">
              {s.label} · {fmtNum(countWords(s.body))} words
            </span>
          </span>
        </button>
      ))}
      {snap && (
        <Modal
          title="Snapshot"
          width={760}
          onClose={() => setView(null)}
          footer={
            <>
              <button
                className="btn btn-ghost btn-danger"
                onClick={async () => {
                  if (
                    !(await confirmAction('Delete this snapshot?', { message: 'The chapter itself is not affected.' }))
                  )
                    return
                  useStore.getState().update((d) => {
                    const c = d.chapters.find((x) => x.id === ch.id)!
                    c.snapshots = c.snapshots.filter((x) => x.id !== snap.id)
                  })
                  setView(null)
                }}
              >
                <Trash /> Delete
              </button>
              <span className="spacer" />
              <button className="btn btn-ghost" onClick={() => setView(null)}>
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  takeSnapshot(ch.id, 'Before restoring an older snapshot')
                  setChapterBody(ch.id, snap.body)
                  setView(null)
                  useStore
                    .getState()
                    .toast('Snapshot restored. The previous text was saved as a snapshot too.', { tone: 'success' })
                }}
              >
                <RotateCcw /> Restore this version
              </button>
            </>
          }
        >
          <div className="snap-preview prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(snap.body) }} />
        </Modal>
      )}
    </>
  )
}
