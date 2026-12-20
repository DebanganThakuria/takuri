import { useMemo } from 'react'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { renderMarkdown } from '../../lib/md'
import { Avatar, Modal } from '../../components/ui'

/** A quick look at a codex entry without leaving the chapter. */
export function Peek({ id, onClose }: { id: string; onClose: () => void }) {
  const p = useStore((s) => s.project)!
  const e = p.entities.find((x) => x.id === id)
  const html = useMemo(() => (e ? renderMarkdown(e.body, p) : ''), [e, p])
  if (!e) return null
  return (
    <Modal
      title={
        <span className="row" style={{ gap: '0.7rem' }}>
          <Avatar entity={e} size={40} />
          {e.name}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button className="btn btn-primary" onClick={() => go('codex', e.kind, e.id)}>
            Open in codex
          </button>
        </>
      }
    >
      <p className="muted" style={{ marginBottom: '0.8rem' }}>
        {e.summary}
      </p>
      {e.fields.length > 0 && (
        <dl className="facts">
          {e.fields.map((f, i) => (
            <div key={i}>
              <dt>{f.key}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="prose small-prose" dangerouslySetInnerHTML={{ __html: html }} />
    </Modal>
  )
}
