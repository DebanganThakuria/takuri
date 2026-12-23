import { useState } from 'react'
import { ArrowLeft, Bot, Shapes, Trash, Waypoints } from 'lucide-react'
import { useStore } from '../../lib/store'
import { go, routeHref } from '../../lib/router'
import { KIND_META, deleteEntity, patchEntity } from '../../lib/actions'
import { isTracked } from '../../lib/tracking'
import { ENTITY_KINDS, type Entity } from '../../lib/types'
import { uid } from '../../lib/util'
import { confirmAction, useMenu, type MenuItem } from '../../components/ui'
import { copyText, entityContext } from '../../lib/ai'
import { EntityHeader } from './EntityHeader'
import { EntityProfile } from './EntityProfile'
import { History } from './History'
import { Links } from './Links'
import { NameIdeas } from './NameIdeas'
import { Progression } from './Progression'

/** The More menu: change the entry's kind, or delete it. */
function entityMenuItems(e: Entity): MenuItem[] {
  return [
    ...ENTITY_KINDS.filter((k) => k !== e.kind).map((k) => ({
      label: `Make it a ${KIND_META[k].label.toLowerCase()}`,
      icon: <Shapes />,
      run: () => {
        patchEntity(e.id, { kind: k })
        go('codex', k, e.id)
      },
    })),
    { sep: true, label: '' },
    {
      label: `Delete ${e.name}`,
      icon: <Trash />,
      danger: true,
      run: async () => {
        if (
          !(await confirmAction(`Delete ${e.name}?`, {
            message:
              'They are removed from boards, maps and the timeline too. Chapters keep their text. You can undo right after.',
            confirmLabel: 'Delete',
          }))
        )
          return
        deleteEntity(e.id)
        go('codex', e.kind)
      },
    },
  ]
}

/** Pins the entry to the story's first board (unless it is there already) and opens the board. */
function showOnBoard(e: Entity) {
  const b = useStore.getState().project?.boards[0]
  if (!b) return
  if (b.cards.some((c) => c.ref.id === e.id)) return go('board', b.id)
  useStore.getState().update((d) => {
    const bb = d.boards.find((x) => x.id === b.id)!
    const maxX = Math.max(0, ...bb.cards.map((c) => c.x))
    bb.cards.push({ id: uid('card'), ref: { type: 'entity', id: e.id }, x: maxX + 280, y: 200 })
  })
  go('board', b.id)
}

/**
 * One codex entry's page: header, then the Profile, Whereabouts (characters) or Holders (items), Progression
 * (characters) and Appearances & links tabs.
 */
export function EntityDetail({ e }: { e: Entity }) {
  const [tab, setTab] = useState<'profile' | 'history' | 'progress' | 'links'>('profile')
  const menu = useMenu()
  const set = (patch: Partial<Entity>, tag?: string) => patchEntity(e.id, patch, tag)
  const [names, setNames] = useState(false)
  const isChar = e.kind === 'character'

  const copyAI = async () => {
    const ok = await copyText(entityContext(useStore.getState().project!, e.id))
    useStore
      .getState()
      .toast(ok ? `Copied ${e.name} for an AI assistant` : 'Copy failed', { tone: ok ? 'success' : 'warn' })
  }

  return (
    <div className="page">
      <div className="page-inner entity">
        <div className="row" style={{ marginBottom: '1.2rem' }}>
          <a className="btn btn-ghost btn-sm" href={routeHref('codex', e.kind)}>
            <ArrowLeft /> {KIND_META[e.kind].plural}
          </a>
          <span className="spacer" />
          <button
            className="btn btn-sm"
            onClick={copyAI}
            title="Copy a Markdown brief of this entry for an AI assistant"
          >
            <Bot /> <span className="hide-sm">Copy for AI</span>
          </button>
          <button className="btn btn-sm" onClick={() => showOnBoard(e)}>
            <Waypoints /> <span className="hide-sm">On board</span>
          </button>
          <button
            className="btn btn-sm"
            aria-label="More actions"
            aria-haspopup="menu"
            onClick={(ev) => menu.openAt(ev.currentTarget, entityMenuItems(e))}
          >
            More
          </button>
        </div>

        <EntityHeader e={e} set={set} onNameIdeas={() => setNames(true)} />

        <div className="ent-tabs seg">
          <button className={tab === 'profile' ? 'on' : ''} onClick={() => setTab('profile')}>
            Profile
          </button>
          {isTracked(e) && (
            <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
              {isChar ? 'Whereabouts' : 'Holders'}
            </button>
          )}
          {isChar && (
            <button className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}>
              Progression
            </button>
          )}
          <button className={tab === 'links' ? 'on' : ''} onClick={() => setTab('links')}>
            Appearances & links
          </button>
        </div>

        {tab === 'profile' && <EntityProfile e={e} set={set} />}
        {tab === 'history' && isTracked(e) && <History e={e} />}
        {tab === 'progress' && isChar && <Progression e={e} />}
        {tab === 'links' && <Links e={e} />}
      </div>
      {names && <NameIdeas kind={e.kind} onClose={() => setNames(false)} onUse={(n) => set({ name: n })} />}
      {menu.node}
    </div>
  )
}
