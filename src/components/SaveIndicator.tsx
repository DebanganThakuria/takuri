import { useEffect, useState } from 'react'
import { useStore, retrySave } from '../lib/store'
import { reconnectLibrary } from '../lib/storage/session'
import '../styles/storage.css'

/** After this long with changes not on disk, the indicator turns red. */
const LATE_MS = 10_000

/** Whether unsaved changes have waited too long, re-checked every second while there are any. */
function useLate() {
  const saveState = useStore((s) => s.saveState)
  const since = useStore((s) => s.unsavedSince)
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    if (saveState === 'saved') return
    const t = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(t)
  }, [saveState])
  return saveState === 'error' || (saveState !== 'saved' && since !== null && clock - since > LATE_MS)
}

/** The rail's save status: Saved to disk, Saving… or Not saved (red), with the reason on hover. */
export function SaveIndicator() {
  const saveState = useStore((s) => s.saveState)
  const problem = useStore((s) => s.saveProblem)
  const late = useLate()
  const label = saveState === 'saved' ? 'Saved to disk' : late ? 'Not saved' : 'Saving…'
  const title = late && problem ? `Not saved: ${problem.reason}` : label
  return (
    <div
      className={`save-state ${saveState === 'saved' ? 'ok' : late ? 'late' : 'busy'}`}
      role="status"
      title={title}
      aria-label={title}
    >
      <span className="save-dot" aria-hidden="true" />
      <span className="save-label">{label}</span>
    </div>
  )
}

/** A notice over the screen while saves fail: the reason, and the fix (reconnect or retry). */
export function SaveProblem() {
  const problem = useStore((s) => s.saveProblem)
  const saveState = useStore((s) => s.saveState)
  if (!problem || saveState !== 'error') return null
  const fix = async () => {
    if (problem.fix === 'reconnect' && !(await reconnectLibrary())) return
    await retrySave()
  }
  return (
    <div className="save-problem" role="alert">
      <span>
        <strong>Not saved.</strong> {problem.reason} Your changes are kept in this browser
        {problem.fix === 'retry' ? ' and Takuri keeps trying.' : '.'}
      </span>
      <button className="btn btn-sm btn-primary" onClick={fix}>
        {problem.fix === 'reconnect' ? 'Reconnect' : 'Retry'}
      </button>
    </div>
  )
}
