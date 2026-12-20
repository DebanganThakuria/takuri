import { FileText } from 'lucide-react'
import { totalWords, wordsOf } from '../../../lib/cache'
import { fmtNum } from '../../../lib/util'
import type { ChapterStatus, Project } from '../../../lib/types'
import { STATUS_META } from '../../../lib/model'
import { stagger } from '../stagger'
import { StatusBar } from './StatusBar'

/** Length in pages and reading time, and each volume's chapters by status. */
export function Manuscript({ p }: { p: Project }) {
  const vols = p.volumes.toSorted((a, b) => a.order - b.order)
  const total = Math.max(1, totalWords(p.chapters))
  return (
    <section className="panel dash-card manuscript" style={stagger(3)}>
      <h2 className="card-title">
        <FileText size={16} /> Manuscript
      </h2>
      <p className="manu-line">
        About {fmtNum(Math.max(1, Math.round(total / 250)))} pages, {fmtNum(Math.max(1, Math.round(total / 238)))}{' '}
        minutes to read.
      </p>
      <div className="vols">
        {vols.map((v) => {
          const list = p.chapters.filter((c) => c.volumeId === v.id)
          const words = list.reduce((n, c) => n + wordsOf(c), 0)
          return (
            <div key={v.id} className="vol-row">
              <div className="vol-row-head">
                <span className="truncate">{v.title}</span>
                <span className="faint small">
                  {fmtNum(words)} words · {list.length} ch
                </span>
              </div>
              <div className="status-bar" style={{ width: `${Math.max(8, (words / total) * 100)}%`, minWidth: 24 }}>
                {(Object.keys(STATUS_META) as ChapterStatus[]).map((s) => {
                  const n = list.filter((c) => c.status === s).length
                  return n ? (
                    <span
                      key={s}
                      style={{ flex: n, background: STATUS_META[s].color }}
                      title={`${STATUS_META[s].label}: ${n}`}
                    />
                  ) : null
                })}
              </div>
            </div>
          )
        })}
      </div>
      <StatusBar p={p} legendOnly />
    </section>
  )
}
