import { Download, FileArchive, FileText, HardDrive } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { download, slugify } from '../../../lib/util'
import { manuscript, projectToZip } from '../../../lib/files'
import { withoutSuggestions } from '../../../lib/suggestions'

/** Downloads: the story folder as a zip, the manuscript, or a full JSON backup. */
export function ExportStory() {
  const p = useStore((s) => s.project)!
  return (
    <section className="set-card panel">
      <h2>
        <Download size={18} /> Export
      </h2>
      <div className="export-grid">
        <button
          className="export-card"
          onClick={async () => {
            download(`${slugify(p.title)}.zip`, await projectToZip(p))
          }}
        >
          <FileArchive />
          <strong>Project as zip</strong>
          <span className="faint small">The story’s folder: Markdown files and images. Import it anywhere.</span>
        </button>
        <button
          className="export-card"
          onClick={() => download(`${slugify(p.title)}.md`, manuscript(p), 'text/markdown')}
        >
          <FileText />
          <strong>Manuscript (.md)</strong>
          <span className="faint small">All chapters in order, notes and TODOs removed. Ready to post or convert.</span>
        </button>
        <button
          className="export-card"
          onClick={() => {
            const json = JSON.stringify({ takuri: 1, project: withoutSuggestions(p) })
            download(`${slugify(p.title)}.takuri.json`, json, 'application/json')
          }}
        >
          <HardDrive />
          <strong>Full backup (.json)</strong>
          <span className="faint small">One file with everything, including snapshots.</span>
        </button>
      </div>
    </section>
  )
}
