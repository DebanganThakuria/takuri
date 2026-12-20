import { useEffect, useState, type CSSProperties } from 'react'
import { Timer, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { readLocalJson } from '../lib/localJson'
import { fmtNum } from '../lib/util'
import { totalWords as sumWords } from '../lib/cache'

interface SprintState {
  endsAt: number
  minutes: number
  startWords: number
}

const KEY = 'takuri:sprint'

function totalWords() {
  const p = useStore.getState().project
  return p ? sumWords(p.chapters) : 0
}

/** A timed writing sprint that counts words added across the manuscript. */
export function SprintButton() {
  const [open, setOpen] = useState(false)
  const [sprint, setSprint] = useState<SprintState | null>(() => {
    const saved = readLocalJson(KEY) as SprintState | null
    return saved && saved.endsAt > Date.now() ? saved : null
  })
  const [now, setNow] = useState(() => Date.now())
  const project = useStore((s) => s.project)

  // Tick once a second; when time is up, report the result and end the sprint.
  useEffect(() => {
    if (!sprint) return
    const timer = setInterval(() => {
      const t = Date.now()
      if (t < sprint.endsAt) return setNow(t)
      const w = Math.max(0, totalWords() - sprint.startWords)
      useStore
        .getState()
        .toast(
          `Sprint done: ${fmtNum(w)} words in ${sprint.minutes} minutes (${Math.round(w / sprint.minutes)} a minute).`,
          { tone: 'success' },
        )
      localStorage.removeItem(KEY)
      setSprint(null)
    }, 1000)
    return () => clearInterval(timer)
  }, [sprint])

  const written = sprint && project ? Math.max(0, totalWords() - sprint.startWords) : 0

  const start = (minutes: number) => {
    const s = { endsAt: Date.now() + minutes * 60_000, minutes, startWords: totalWords() }
    localStorage.setItem(KEY, JSON.stringify(s))
    setSprint(s)
    setNow(Date.now())
    setOpen(false)
  }
  const stop = () => {
    localStorage.removeItem(KEY)
    setSprint(null)
  }

  if (sprint) {
    const left = Math.max(0, sprint.endsAt - now)
    const mm = Math.floor(left / 60000)
    const ss = Math.floor((left % 60000) / 1000)
    const pct = 1 - left / (sprint.minutes * 60000)
    return (
      <div className="sprint-live" title="Writing sprint" style={{ '--pct': `${pct * 100}%` } as CSSProperties}>
        <Timer size={15} />
        <span className="sprint-time">
          {mm}:{String(ss).padStart(2, '0')}
        </span>
        <span className="faint hide-sm">· {fmtNum(written)} words</span>
        <button className="icon-btn sm" onClick={stop} aria-label="Stop sprint">
          <X />
        </button>
      </div>
    )
  }

  return (
    <div className="sprint-wrap">
      <button className={`icon-btn ${open ? 'active' : ''}`} title="Writing sprint" onClick={() => setOpen(!open)}>
        <Timer />
      </button>
      {open && (
        <div className="sprint-pop panel">
          <div className="small" style={{ fontWeight: 650, marginBottom: '0.5rem' }}>
            Start a writing sprint
          </div>
          <div className="row" style={{ gap: '0.35rem' }}>
            {[10, 15, 25, 45, 60].map((m) => (
              <button key={m} className="btn btn-sm" onClick={() => start(m)}>
                {m} min
              </button>
            ))}
          </div>
          <p className="faint tiny" style={{ marginTop: '0.5rem' }}>
            Counts new words in any chapter until the timer ends.
          </p>
        </div>
      )}
    </div>
  )
}
