import { Trash } from 'lucide-react'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import type { Entity } from '../../lib/types'
import { Swatches } from '../../components/ui'
import { Editor } from '../../components/editor/Editor'
import { Facts } from './Facts'
import { Members } from './Members'
import { TagList } from './TagList'

/** The Profile tab: free-form notes, facts, aliases and tags, members and colour. */
export function EntityProfile({ e, set }: { e: Entity; set: (patch: Partial<Entity>, tag?: string) => void }) {
  return (
    <div className="ent-grid">
      <section className="panel ent-notes">
        <div className="section-title">Notes</div>
        <div className="notes-editor">
          <Editor
            docKey={`notes:${e.id}`}
            value={e.body}
            autoFocus={false}
            onChange={(v) => set({ body: v }, 'body')}
            placeholder="Backstory, appearance, voice, secrets. Markdown and [[links]] work here."
            onOpenEntity={(id) => {
              const x = useStore.getState().project?.entities.find((y) => y.id === id)
              if (x) go('codex', x.kind, x.id)
            }}
          />
        </div>
      </section>
      <aside className="ent-side">
        <section className="panel">
          <div className="section-title">Facts</div>
          <Facts e={e} />
        </section>
        <section className="panel">
          <div className="section-title">Also known as</div>
          <TagList
            values={e.aliases}
            onChange={(aliases) => set({ aliases })}
            noun="alias"
            placeholder="Add alias…"
            chipClass="tag on"
          />
          <div className="section-title" style={{ marginTop: '1rem' }}>
            Tags
          </div>
          <TagList
            values={e.tags}
            onChange={(tags) => set({ tags })}
            noun="tag"
            placeholder="Add tag…"
            chipClass="tag"
            prefix="#"
            clean={(v) => v.replace(/^#/, '')}
          />
        </section>
        {e.kind === 'faction' && <Members e={e} />}
        <section className="panel">
          <div className="section-title">Colour</div>
          <Swatches value={e.color} onChange={(c) => set({ color: c })} />
          {e.image && (
            <button
              className="btn btn-sm btn-ghost"
              style={{ marginTop: '0.8rem' }}
              onClick={() => set({ image: undefined })}
            >
              <Trash /> Remove picture
            </button>
          )}
        </section>
      </aside>
    </div>
  )
}
