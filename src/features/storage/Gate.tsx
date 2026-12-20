import { useState, type ReactNode } from 'react'
import { FolderOpen } from 'lucide-react'
import { Logo } from '../../components/Logo'
import { useStore, openLastStory } from '../../lib/store'
import { reconnectLibrary } from '../../lib/storage/session'
import '../../styles/storage.css'

/** A calm full-screen card shown instead of the app until storage is usable. */
function GateCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="gate">
      <section className="gate-card panel" aria-labelledby="gate-title">
        <Logo size={40} />
        <h1 id="gate-title" className="display">
          {title}
        </h1>
        {children}
      </section>
    </main>
  )
}

/** Shown in browsers that cannot give a page a folder: Takuri cannot keep stories there. */
export function Unsupported() {
  return (
    <GateCard title="Takuri needs a browser that can save to a folder">
      <p>
        Takuri keeps your stories as plain files in a folder on your computer, so they are always yours. This browser
        cannot give a web page a folder to save in.
      </p>
      <p>Open Takuri in Chrome, Edge, Brave, Arc, Opera or Vivaldi to write.</p>
    </GateCard>
  )
}

/** Shown on start when the browser forgot its permission for the library folder. */
export function Reconnect() {
  const name = useStore((s) => s.libraryName)
  const [denied, setDenied] = useState(false)
  const reconnect = async () => {
    setDenied(false)
    if (await reconnectLibrary()) await openLastStory()
    else setDenied(true)
  }
  return (
    <GateCard title="Reconnect to your Takuri folder">
      <p>
        Your browser asks again after a restart before Takuri may open {name ? <strong>{name}</strong> : 'your folder'}.
        Nothing changes until you reconnect.
      </p>
      <button className="btn btn-primary btn-lg" onClick={reconnect}>
        <FolderOpen /> Reconnect
      </button>
      {denied && <p className="gate-note">Permission was not given. Try again, and choose Allow when asked.</p>}
    </GateCard>
  )
}
