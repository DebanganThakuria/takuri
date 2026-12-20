import { useStore } from '../../lib/store'
import { ENTITY_KINDS, type EntityKind } from '../../lib/types'
import { EntityDetail } from './EntityDetail'
import { EntityList } from './EntityList'
import '../../styles/codex.css'

/** The codex screen: one entry's page when an id is given, otherwise the list for a kind. */
export function Codex({ kind, id }: { kind?: string; id?: string }) {
  const p = useStore((s) => s.project)!
  const k = (ENTITY_KINDS.includes(kind as EntityKind) ? kind : 'character') as EntityKind
  const entity = id ? p.entities.find((e) => e.id === id) : undefined
  if (id && entity) return <EntityDetail key={entity.id} e={entity} />
  return <EntityList kind={k} />
}
