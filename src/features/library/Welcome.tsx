import type { ReactNode } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { BookCover } from '../../components/BookCover'
import { useStore } from '../../lib/store'
import { ChooseFolder } from '../../components/ChooseFolder'

/** The first-run shelf: what Takuri is, then the library folder, then ways to start or import a story. */
export function Welcome({
  needsFolder,
  onNew,
  onSample,
  actions,
}: {
  needsFolder: boolean
  onNew: () => void
  onSample: () => void
  actions: ReactNode
}) {
  const libraryName = useStore((s) => s.libraryName)
  return (
    <section className="welcome">
      <div className="welcome-text">
        <h1 className="display">Spin your story into thread.</h1>
        <p>
          Takuri keeps a whole novel in one place: chapters, characters, places, timelines, maps and a board of red
          string. It runs on your computer, and your words stay there unless you connect an AI assistant.
        </p>
        {needsFolder ? (
          <ChooseFolder />
        ) : (
          <>
            <div className="welcome-cta">
              <button className="btn btn-primary btn-lg" onClick={onNew}>
                <Plus /> Start a new story
              </button>
              <button className="btn btn-lg" onClick={onSample}>
                <Sparkles /> Explore a sample
              </button>
              {actions}
            </div>
            <p className="library-folder faint small">Stories are saved in {libraryName}.</p>
          </>
        )}
      </div>
      <div className="welcome-books" aria-hidden="true">
        <BookCover
          seed="w1"
          title="The Ashen Crown"
          subtitle="Book One"
          author="You"
          theme="ember"
          width={170}
          tilt={false}
          className="wb wb1"
        />
        <BookCover
          seed="w2"
          title="Salt and Starlight"
          author="You"
          theme="salt"
          width={150}
          tilt={false}
          className="wb wb2"
        />
        <BookCover
          seed="w3"
          title="The Lantern Archive"
          author="You"
          theme="moss"
          width={140}
          tilt={false}
          className="wb wb3"
        />
      </div>
      <div className="welcome-points">
        <div>
          <strong>Yours, offline</strong>
          <span>Saved as you pause, as Markdown files in a folder on this computer that you choose.</span>
        </div>
        <div>
          <strong>Built for long fiction</strong>
          <span>Volumes, arcs, power systems, foreshadowing and release schedules for serials.</span>
        </div>
        <div>
          <strong>Friendly to AI</strong>
          <span>Plain Markdown with a little YAML, plus one-click context bundles for any assistant.</span>
        </div>
      </div>
    </section>
  )
}
