import { useRef, type CSSProperties } from 'react'
import { Dice5, ImagePlus } from 'lucide-react'
import { useStore } from '../../lib/store'
import { KIND_META } from '../../lib/actions'
import type { Entity } from '../../lib/types'
import { imageToDataURL } from '../../lib/util'
import { Avatar, InlineText } from '../../components/ui'
import { GuideButton } from '../../components/guide/GuideButton'

const ROLES = [
  'Protagonist',
  'Deuteragonist',
  'Antagonist',
  'Mentor',
  'Rival',
  'Love interest',
  'Ally',
  'Side character',
  'Villain',
]

/** An entry's portrait, name, summary, and (by kind) role, status and home location. */
export function EntityHeader({
  e,
  set,
  onNameIdeas,
}: {
  e: Entity
  set: (patch: Partial<Entity>, tag?: string) => void
  onNameIdeas: () => void
}) {
  const entities = useStore((s) => s.project!.entities)
  const fileRef = useRef<HTMLInputElement>(null)
  const parents = entities.filter((x) => x.kind === 'location' && x.id !== e.id)
  const isChar = e.kind === 'character'
  return (
    <header className="ent-head" style={{ '--c': e.color } as CSSProperties}>
      <button className="ent-portrait" onClick={() => fileRef.current?.click()} title="Upload a portrait or picture">
        {e.image ? <img src={e.image} alt="" /> : <Avatar entity={e} size={112} radius={30} />}
        <span className="ent-portrait-hint">
          <ImagePlus size={16} />
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (ev) => {
          const f = ev.target.files?.[0]
          if (f) set({ image: await imageToDataURL(f, 900) })
          ev.target.value = ''
        }}
      />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="faint small">{KIND_META[e.kind].label}</div>
        <div className="row" style={{ gap: '0.3rem' }}>
          <GuideButton id="codex" />
          <InlineText
            className="ghost-input display ent-name"
            value={e.name}
            onChange={(v) => set({ name: v }, 'name')}
            ariaLabel="Name"
          />
          <button className="icon-btn" title="Name ideas" onClick={onNameIdeas}>
            <Dice5 />
          </button>
        </div>
        <InlineText
          multiline
          className="ghost-input ent-summary"
          value={e.summary}
          placeholder="A one-line hook: who or what this is."
          onChange={(v) => set({ summary: v.replace(/\n/g, ' ') }, 'summary')}
          ariaLabel="Summary"
        />
        <div className="ent-meta">
          {isChar && (
            <>
              <input
                className="input ent-role"
                value={e.role ?? ''}
                placeholder="Role"
                onChange={(ev) => set({ role: ev.target.value })}
                aria-label="Role"
                list="roles"
              />
              <datalist id="roles">
                {ROLES.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
              <select
                className="select ent-status"
                value={e.status ?? 'alive'}
                onChange={(ev) => set({ status: ev.target.value as Entity['status'] })}
                aria-label="Status"
              >
                <option value="alive">Alive</option>
                <option value="dead">Dead</option>
                <option value="missing">Missing</option>
                <option value="unknown">Unknown</option>
              </select>
            </>
          )}
          {e.kind !== 'lore' && (
            <select
              className="select ent-parent"
              value={e.parentId ?? ''}
              onChange={(ev) => set({ parentId: ev.target.value || undefined })}
              aria-label={e.kind === 'location' ? 'Inside' : 'Based in'}
            >
              <option value="">{e.kind === 'location' ? 'Not inside another place' : 'No home location'}</option>
              {parents.map((l) => (
                <option key={l.id} value={l.id}>
                  {e.kind === 'location' ? 'Inside' : 'Based in'} {l.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </header>
  )
}
