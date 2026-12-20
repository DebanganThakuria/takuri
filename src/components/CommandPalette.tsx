import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useStore } from '../lib/store'
import { paletteItems, score, type PaletteItem } from './paletteItems'

/** The ⌘K search and command palette, mounted only while open. */
export function CommandPalette() {
  const open = useStore((s) => s.paletteOpen)
  const setOpen = useStore((s) => s.setPalette)
  if (!open) return null
  return <Palette onClose={() => setOpen(false)} />
}

function Palette({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const items = useMemo(() => paletteItems(project), [project])

  const results = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (!query)
      return items
        .filter((i) => ['Go to', 'Create', 'Commands'].includes(i.group) || i.group === 'Chapters')
        .slice(0, 40)
    const scored = items
      .map((i) => ({ i, s: Math.max(score(query, i.title), i.hint ? score(query, i.hint) * 0.7 : 0) }))
      .filter((x) => x.s > 0)
      .toSorted((a, b) => b.s - a.s)
      .map((x) => x.i)
      .slice(0, 50)
    // Full text hits inside chapters and notes
    if (query.length > 2) {
      for (const it of items) {
        if (!it.text || scored.includes(it)) continue
        const idx = it.text.toLowerCase().indexOf(query)
        if (idx >= 0) {
          const snip = it.text.slice(Math.max(0, idx - 30), idx + query.length + 50).replace(/\s+/g, ' ')
          scored.push({ ...it, id: it.id + '-txt', group: 'Found in text', hint: `…${snip}…` })
        }
        if (scored.length > 70) break
      }
    }
    return scored
  }, [q, items])

  useEffect(() => {
    listRef.current?.querySelectorAll('.pal-item')[sel]?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const run = (i: PaletteItem | undefined) => {
    if (!i) return
    onClose()
    i.run()
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal palette" role="dialog" aria-label="Search and commands">
        <div className="pal-search">
          <Search />
          <input
            autoFocus
            placeholder="Search chapters, characters, places, or type a command…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSel((s) => Math.min(s + 1, results.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSel((s) => Math.max(s - 1, 0))
              } else if (e.key === 'Enter') {
                run(results[sel])
              } else if (e.key === 'Escape') onClose()
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div className="pal-list" ref={listRef}>
          {results.length === 0 && <div className="empty small">Nothing matches “{q}”.</div>}
          {results.map((r, idx) => {
            const head = r.group !== results[idx - 1]?.group ? <div className="pal-group">{r.group}</div> : null
            return (
              <div key={r.id}>
                {head}
                <button
                  className={`pal-item ${idx === sel ? 'on' : ''}`}
                  onMouseMove={() => setSel(idx)}
                  onClick={() => run(r)}
                >
                  <span className="pal-icon">{r.icon}</span>
                  <span className="grow truncate">{r.title}</span>
                  {r.hint && <span className="faint small truncate pal-hint">{r.hint}</span>}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
