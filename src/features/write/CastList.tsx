import { useDeferredValue, useMemo } from 'react'
import { useStore } from '../../lib/store'
import { KIND_META } from '../../lib/actions'
import { scanMentions } from '../../lib/cache'
import { Avatar } from '../../components/ui'

/** Live text of a chapter, trailing typing slightly. */
function useLaggingBody(id: string) {
  const body = useStore((s) => s.project?.chapters.find((c) => c.id === id)?.body ?? '')
  return useDeferredValue(body)
}

/** The number of codex entries mentioned in a chapter, or nothing. */
export function CastCount({ id }: { id: string }) {
  const entities = useStore((s) => s.project!.entities)
  const body = useLaggingBody(id)
  const n = useMemo(() => scanMentions(entities, body).length, [entities, body])
  return n ? <span className="faint">{n}</span> : null
}

/** Everyone from the codex mentioned in a chapter; clicking one opens a peek. */
export function CastList({ id, onPeek }: { id: string; onPeek: (id: string) => void }) {
  const entities = useStore((s) => s.project!.entities)
  const body = useLaggingBody(id)
  const cast = useMemo(() => scanMentions(entities, body), [entities, body])
  return (
    <>
      {cast.length === 0 && (
        <p className="muted small">
          Nobody from the codex appears yet. Type [[ in the editor to link someone, or just write their name.
        </p>
      )}
      {cast.map((e) => (
        <button key={e.id} className="cast-row" onClick={() => onPeek(e.id)}>
          <Avatar entity={e} size={34} />
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="row" style={{ gap: '0.4rem' }}>
              <strong className="truncate">{e.name}</strong>
              <span className="faint tiny">{e.role || KIND_META[e.kind].label}</span>
            </span>
            <span className="small muted cast-sum">{e.summary}</span>
          </span>
        </button>
      ))}
    </>
  )
}
