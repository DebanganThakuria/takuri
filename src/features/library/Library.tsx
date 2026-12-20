import { useMemo, useRef, useState } from 'react'
import { FolderOpen, Plus, Search, Settings, Upload } from 'lucide-react'
import { useStore } from '../../lib/store'
import { sampleProject } from '../../lib/sample'
import { Logo } from '../../components/Logo'
import { useMenu } from '../../components/ui'
import { fmtNum, uid, plural } from '../../lib/util'
import type { Project } from '../../lib/types'
import { readOutsideFolder } from '../../lib/storage/stories'
import { go } from '../../lib/router'
import { BookItem } from './BookItem'
import { ContinueStory } from './ContinueStory'
import { NewStoryDialog } from './NewStoryDialog'
import { projectFromFile, storyMenuItems } from './storyFiles'
import { Welcome } from './Welcome'
import '../../styles/shelf.css'
import { GuideButton } from '../../components/guide/GuideButton'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Writing late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** The shelf of every story in the library folder, shown when no story is open. */
export function Library() {
  const projects = useStore((s) => s.projects)
  const needsFolder = useStore((s) => s.storage) !== 'ready'
  const libraryName = useStore((s) => s.libraryName)
  const addProject = useStore((s) => s.addProject)
  const openProject = useStore((s) => s.openProject)
  const toast = useStore((s) => s.toast)
  const [creating, setCreating] = useState(false)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'recent' | 'title'>('recent')
  const fileRef = useRef<HTMLInputElement>(null)
  const menu = useMenu()

  const open = async (id: string, chapter?: string) => {
    await openProject(id)
    go(chapter ? 'write' : '', chapter)
  }

  const createSample = async () => {
    const p = sampleProject()
    await addProject(p)
    await open(p.id)
    toast('Opened the sample story. Explore, edit or delete it.', { tone: 'success' })
  }

  const importFile = async (file: File) => {
    try {
      let p: Project = await projectFromFile(file)
      if (projects.some((x) => x.id === p.id)) p = { ...p, id: uid('prj'), title: `${p.title} (imported)` }
      await addProject(p)
      await open(p.id)
      toast(`Imported ${p.title}`, { tone: 'success' })
    } catch (err) {
      toast(`Could not import that file: ${(err as Error).message}`, { tone: 'warn' })
    }
  }

  const importFolder = async () => {
    try {
      let p = await readOutsideFolder()
      if (!p) return
      // Never replace a story already on the shelf: bring the folder in as a copy.
      if (useStore.getState().projects.some((x) => x.id === p!.id))
        p = { ...p, id: uid('prj'), title: `${p.title} (from folder)` }
      await addProject(p)
      await open(p.id)
      toast(`Copied ${p.title} into your Takuri folder`, { tone: 'success' })
    } catch (err) {
      toast((err as Error).message, { tone: 'warn' })
    }
  }

  const recent = projects[0]
  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    const l = projects.filter(
      (m) => !query || m.title.toLowerCase().includes(query) || (m.subtitle ?? '').toLowerCase().includes(query),
    )
    return sort === 'title' ? l.toSorted((a, b) => a.title.localeCompare(b.title)) : l
  }, [projects, q, sort])
  const totalWords = projects.reduce((n, m) => n + m.words, 0)

  const actions = (
    <>
      <button className="btn btn-ghost" onClick={() => fileRef.current?.click()} title="Import a zip or backup">
        <Upload /> <span className="hide-sm">Import</span>
      </button>
      <button className="btn btn-ghost" onClick={importFolder} title="Open a story folder">
        <FolderOpen /> <span className="hide-sm">Open folder</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".zip,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void importFile(f)
          e.target.value = ''
        }}
      />
    </>
  )

  return (
    <div className="library">
      <div className="shelf">
        <header className="shelf-top">
          <div className="shelf-brand">
            <Logo size={30} />
            <span>Takuri</span>
          </div>
          <span className="spacer" />
          {projects.length > 0 && !needsFolder && actions}
          <a className="icon-btn" href="#/settings" title="Settings">
            <Settings />
          </a>
        </header>

        {projects.length === 0 || needsFolder ? (
          <Welcome
            needsFolder={needsFolder}
            onNew={() => setCreating(true)}
            onSample={createSample}
            actions={actions}
          />
        ) : (
          <>
            <section className="shelf-hero">
              <div className="shelf-hello">
                <p className="faint">{greeting()}.</p>
                <div className="title-row">
                  <h1 className="display">Your shelf</h1>
                  <GuideButton id="shelf" />
                </div>
                <p className="muted">
                  {plural(projects.length, 'story', 'stories')} · {fmtNum(totalWords)} words, saved in {libraryName}
                </p>
              </div>
              {recent && <ContinueStory story={recent} onOpen={open} />}
            </section>

            <section className="shelf-books">
              <div className="shelf-bar">
                <h2 className="section-title" style={{ margin: 0 }}>
                  All stories
                </h2>
                <span className="spacer" />
                <div className="search-box shelf-search">
                  <Search />
                  <input
                    placeholder="Find a story…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    aria-label="Find a story"
                  />
                </div>
                <div className="seg">
                  <button className={sort === 'recent' ? 'on' : ''} onClick={() => setSort('recent')}>
                    Recent
                  </button>
                  <button className={sort === 'title' ? 'on' : ''} onClick={() => setSort('title')}>
                    A–Z
                  </button>
                </div>
              </div>
              <div className="books">
                <button className="book-new" onClick={() => setCreating(true)}>
                  <span className="book-new-cover">
                    <Plus />
                    <span>New story</span>
                  </span>
                </button>
                {list.map((m) => (
                  <BookItem
                    key={m.id}
                    story={m}
                    onOpen={() => open(m.id)}
                    onOptions={(el) => menu.openAt(el, storyMenuItems(m))}
                  />
                ))}
              </div>
              {list.length === 0 && (
                <p className="muted" style={{ marginTop: '1rem' }}>
                  No story matches “{q}”.
                </p>
              )}
            </section>
            <p className="shelf-foot faint small">
              Want to look around first?{' '}
              <button className="link-btn" onClick={createSample}>
                Open the sample story
              </button>
            </p>
          </>
        )}
      </div>
      {creating && (
        <NewStoryDialog
          onClose={() => setCreating(false)}
          onCreate={async (p) => {
            await addProject(p)
            setCreating(false)
            await open(p.id)
            toast(`Started ${p.title}`, { tone: 'success' })
          }}
        />
      )}
      {menu.node}
    </div>
  )
}
