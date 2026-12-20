import { BookOpen, Bot, Download, FileText } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { download, slugify } from '../../../lib/util'
import { AGENTS_MD, storyBible } from '../../../lib/files'
import { copyText } from '../../../lib/ai'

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
        Every story is Markdown with a little YAML. An AI agent can work in the story’s folder directly (start it with{' '}
        <code>AGENTS.md</code>); Takuri picks up its edits within a few seconds, and you can undo them. You can also
        paste a bundle. Chapter and codex pages have a “Copy for AI” button.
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
