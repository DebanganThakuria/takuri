import { useState, type ReactNode } from 'react'
import { BookOpen, Layers, Rows3 } from 'lucide-react'
import { templateProject, type StoryTemplate } from '../../lib/actions'
import type { Project } from '../../lib/types'
import { BookCover } from '../../components/BookCover'
import { COVER_THEMES } from '../../components/coverThemes'
import { Modal } from '../../components/ui'

const GENRES = [
  'Fantasy',
  'Progression fantasy',
  'Romance',
  'Science fiction',
  'Mystery',
  'Thriller',
  'Horror',
  'Literary',
  'Other',
]
const TEMPLATES: { id: StoryTemplate; name: string; blurb: string; icon: ReactNode }[] = [
  { id: 'blank', name: 'Blank', blurb: 'One volume, one empty chapter.', icon: <BookOpen /> },
  {
    id: 'serial',
    name: 'Web serial',
    blurb: 'An arc with release dates, a daily goal and a power system to fill in.',
    icon: <Rows3 />,
  },
  {
    id: 'acts',
    name: 'Three acts',
    blurb: 'Act I, II and III, with the main story beats ready to place.',
    icon: <Layers />,
  },
]

/** The new story form: title, names, genre, template and cover colour, with a live cover preview. */
export function NewStoryDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (p: Project) => void }) {
  const [title, setTitle] = useState('')
  const [sub, setSub] = useState('')
  const [author, setAuthor] = useState(() => localStorage.getItem('takuri:author') ?? '')
  const [genre, setGenre] = useState('Fantasy')
  const [theme, setTheme] = useState('ember')
  const [tpl, setTpl] = useState<StoryTemplate>('blank')
  const create = () => {
    const p = templateProject(tpl, title.trim() || 'Untitled story')
    p.subtitle = sub.trim()
    p.author = author.trim()
    if (tpl !== 'serial' || genre !== 'Fantasy') p.genre = genre
    p.coverTheme = theme
    if (author.trim()) localStorage.setItem('takuri:author', author.trim())
    onCreate(p)
  }
  return (
    <Modal
      title="Start a new story"
      onClose={onClose}
      width={820}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={create}>
            Create story
          </button>
        </>
      }
    >
      <form
        className="newstory"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <div className="newstory-form">
          <div className="field">
            <label className="label" htmlFor="np-title">
              Title
            </label>
            <input
              id="np-title"
              className="input input-lg"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="The Ashen Crown"
            />
          </div>
          <div className="two">
            <div className="field">
              <label className="label" htmlFor="np-sub">
                Series or subtitle
              </label>
              <input
                id="np-sub"
                className="input"
                value={sub}
                onChange={(e) => setSub(e.target.value)}
                placeholder="Book One of…"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="np-author">
                Author or pen name
              </label>
              <input
                id="np-author"
                className="input"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Your name"
              />
            </div>
          </div>
          <div className="field">
            <span className="label">Genre</span>
            <div className="tag-row">
              {GENRES.map((g) => (
                <button type="button" key={g} className={`tag ${genre === g ? 'on' : ''}`} onClick={() => setGenre(g)}>
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label">Start with</span>
            <div className="tpl-grid">
              {TEMPLATES.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={`tpl ${tpl === t.id ? 'on' : ''}`}
                  onClick={() => setTpl(t.id)}
                >
                  <span className="tpl-icon">{t.icon}</span>
                  <strong>{t.name}</strong>
                  <span className="faint tiny">{t.blurb}</span>
                </button>
              ))}
            </div>
          </div>
          <button type="submit" hidden />
        </div>
        <div className="newstory-preview">
          <BookCover
            seed="preview"
            title={title || 'Untitled story'}
            subtitle={sub}
            author={author}
            theme={theme}
            width={190}
          />
          <div className="cover-swatches" role="radiogroup" aria-label="Cover colour">
            {Object.entries(COVER_THEMES).map(([k, t]) => (
              <button
                type="button"
                key={k}
                role="radio"
                aria-checked={theme === k}
                aria-label={t.name}
                title={t.name}
                className={`cover-swatch ${theme === k ? 'on' : ''}`}
                style={{ background: `linear-gradient(140deg, ${t.to}, ${t.from})` }}
                onClick={() => setTheme(k)}
              />
            ))}
          </div>
          <p className="faint tiny" style={{ textAlign: 'center' }}>
            You can upload your own cover later in Story details.
          </p>
        </div>
      </form>
    </Modal>
  )
}
