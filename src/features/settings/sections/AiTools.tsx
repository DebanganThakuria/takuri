import { BookOpen, Bot, Download, FileText } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { download, slugify } from '../../../lib/util'
import { AGENTS_MD, storyBible } from '../../../lib/files'
import { copyText } from '../../../lib/ai'
import { routeHref } from '../../../lib/router'

/** Ways to hand the story to an AI assistant: the story bible and the format guide. */
export function AiTools() {
  const p = useStore((s) => s.project)!
  const toast = useStore((s) => s.toast)
  return (
    <section className="set-card panel">
      <h2>
        <Bot size={18} /> Working with AI
      </h2>
      <p className="muted small set-intro">
        To let an AI app work on this story,{' '}
        <a href={routeHref('settings', 'assistant')}>connect it as your assistant</a>. It then works through Takuri, so
        don’t also let it edit the files in your story folder: Takuri may hold text that is not saved there yet, and a
        half-written file can lose work. For a chat that cannot connect, paste a bundle: chapter and codex pages have a
        button that copies one.
      </p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button
          className="btn"
          onClick={async () => {
            await copyText(storyBible(p))
            toast('Copied the story bible', { tone: 'success' })
          }}
        >
          <BookOpen /> Copy story bible
        </button>
        <button
          className="btn"
          onClick={() => download(`${slugify(p.title)}-story-bible.md`, storyBible(p), 'text/markdown')}
        >
          <Download /> Download story bible
        </button>
        <button className="btn btn-ghost" onClick={() => download('AGENTS.md', AGENTS_MD, 'text/markdown')}>
          <FileText /> Format guide (AGENTS.md)
        </button>
      </div>
    </section>
  )
}
