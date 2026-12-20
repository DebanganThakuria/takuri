import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { chooseLibrary } from '../lib/storage/session'
import '../styles/storage.css'

/** The first-run step: pick the folder every story will be saved in. */
export function ChooseFolder() {
  const [busy, setBusy] = useState(false)
  const choose = async () => {
    setBusy(true)
    try {
      await chooseLibrary()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="folder-step panel">
      <h2>Choose where Takuri keeps your stories</h2>
      <p className="muted">
        Pick or make a folder, for example Documents/Takuri. Each story is saved inside it as a folder of Markdown files
        you can read, back up or sync. Your browser may ask for permission.
      </p>
      <button className="btn btn-primary btn-lg" onClick={choose} disabled={busy}>
        <FolderOpen /> Choose a folder
      </button>
    </div>
  )
}
