import { X } from 'lucide-react'
import { useStore } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { patchEntity, undoToast } from '../../lib/actions'
import type { Entity } from '../../lib/types'
import { Avatar } from '../../components/ui'

/** A faction's members: listed, removable, and added from the cast. */
export function Members({ e }: { e: Entity }) {
  const p = useStore((s) => s.project)!
  const members = (e.memberIds ?? []).map((id) => p.entities.find((x) => x.id === id)).filter(Boolean) as Entity[]
  const candidates = p.entities.filter((x) => x.kind === 'character' && !(e.memberIds ?? []).includes(x.id))
  return (
    <section className="panel">
      <div className="section-title">Members</div>
      {members.map((m) => (
        <div key={m.id} className="member-row">
          <Avatar entity={m} size={26} radius={8} />
          <a href={routeHref('codex', m.kind, m.id)} className="grow">
            {m.name}
          </a>
          <button
            className="icon-btn sm"
            aria-label={`Remove ${m.name}`}
            onClick={() => {
              patchEntity(e.id, { memberIds: (e.memberIds ?? []).filter((x) => x !== m.id) })
              undoToast(`Removed ${m.name} from ${e.name}`)
            }}
          >
            <X />
          </button>
        </div>
      ))}
      {candidates.length > 0 && (
        <select
          className="select"
          style={{ marginTop: '0.5rem' }}
          value=""
          onChange={(ev) =>
            ev.target.value && patchEntity(e.id, { memberIds: [...(e.memberIds ?? []), ev.target.value] })
          }
          aria-label="Add member"
        >
          <option value="">Add a member…</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
    </section>
  )
}
