import { useRef } from 'react'
import { ImagePlus } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { imageToDataURL } from '../../../lib/util'
import { AutoTextarea } from '../../../components/ui'
import { Cover } from '../../../components/Cover'

/** The story's title, names, genre, premise, daily goal and cover. */
export function Story() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const fileRef = useRef<HTMLInputElement>(null)
  const field = (k: 'title' | 'subtitle' | 'author' | 'genre', label: string, ph: string) => (
    <div className="field">
      <label className="label">{label}</label>
      <input
        className="input"
        value={p[k]}
        placeholder={ph}
        onChange={(e) => update((d) => void (d[k] = e.target.value), k)}
      />
    </div>
  )
  return (
    <section className="set-card panel">
      <h2>Story details</h2>
      <div className="story-grid">
        <div>
          {field('title', 'Title', 'The Ashen Crown')}
          {field('subtitle', 'Series or subtitle', 'Book One of…')}
          <div className="two">
            {field('author', 'Author or pen name', 'Your name')}
            {field('genre', 'Genre', 'Progression fantasy')}
          </div>
          <div className="field">
            <label className="label">Premise</label>
            <AutoTextarea
              minRows={3}
              value={p.synopsis}
              placeholder="One or two sentences. This is also given to AI assistants as context."
              onChange={(v) => update((d) => void (d.synopsis = v), 'synopsis')}
              ariaLabel="Premise"
            />
          </div>
          <div className="field">
            <label className="label">Daily word goal</label>
            <input
              className="input"
              type="number"
              min={50}
              step={50}
              value={p.dailyGoal}
              onChange={(e) => update((d) => void (d.dailyGoal = Number(e.target.value) || 500), 'goal')}
              style={{ maxWidth: 160 }}
            />
          </div>
        </div>
        <div>
          <label className="label">Cover</label>
          <button className="cover-pick" onClick={() => fileRef.current?.click()}>
            <Cover seed={p.id} image={p.cover} title={p.cover ? undefined : p.title} />
            <span className="cover-pick-hint">
              <ImagePlus size={16} /> {p.cover ? 'Change' : 'Upload cover'}
            </span>
          </button>
          {p.cover && (
            <button className="btn btn-sm btn-ghost" onClick={() => update((d) => void (d.cover = undefined))}>
              Remove cover
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) {
                const img = await imageToDataURL(f, 1200)
                update((d) => void (d.cover = img))
              }
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </section>
  )
}
