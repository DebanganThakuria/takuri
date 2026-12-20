import { FolderOpen, FolderSync, HardDrive } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { changeLibrary } from '../../../lib/storage/session'
import { folderOf } from '../../../lib/storage/stories'
import { confirmAction } from '../../../components/ui'

/** Asks first, then copies every story into a newly chosen folder. */
async function changeFolder() {
  const ok = await confirmAction('Move your stories to another folder?', {
    message:
      'Choose the new folder next. Takuri copies every story into it and saves there from then on. Your current folder is left as it is.',
    confirmLabel: 'Choose a folder',
    tone: 'primary',
  })
  if (ok) await changeLibrary()
}

/** Where stories are saved: the library folder, this story's folder in it, and changing the library. */
export function LibraryFolder() {
  const p = useStore((s) => s.project)!
  const libraryName = useStore((s) => s.libraryName)
  const folder = folderOf(p.id)
  return (
    <section className="set-card panel">
      <h2>
        <HardDrive size={18} /> Your Takuri folder
      </h2>
      <p className="muted small set-intro">
        Every story is saved as Markdown files in its own folder inside your Takuri folder. Takuri saves when you pause
        and picks up changes made by other programs, such as another editor, git, a cloud drive or an AI agent.
      </p>
      <div className="folder-box">
        <FolderOpen />
        <div className="grow">
          <strong>{libraryName}</strong>
          <div className="faint small">
            This story is in <code>{folder ? `${libraryName}/${folder}` : 'a folder Takuri is still making'}</code>.
          </div>
        </div>
        <button className="btn btn-sm" onClick={changeFolder}>
          <FolderSync /> Change library folder
        </button>
      </div>
    </section>
  )
}
