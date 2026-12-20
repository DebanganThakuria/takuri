import { useState } from 'react'
import { ChartGantt, List, Plus } from 'lucide-react'
import { useStore } from '../../lib/store'
import { newEvent } from '../../lib/actions'
import type { Lane, Project } from '../../lib/types'
import { SWATCHES, uid } from '../../lib/util'
import { EventPanel } from './EventPanel'
import { ListView } from './ListView'
import { VisualTimeline } from './VisualTimeline'
import '../../styles/timeline.css'
import { GuideButton } from '../../components/guide/GuideButton'

/** The timeline screen: events on threads, as a zoomable canvas or a list, with an edit panel. */
export function Timeline() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const [mode, setMode] = useState<'visual' | 'list'>(() => (window.innerWidth < 760 ? 'list' : 'visual'))
  const [sel, setSel] = useState<string | null>(null)
  const [filter, setFilter] = useState<string | null>(null)
  const selected = p.events.find((e) => e.id === sel)

  const events = filter ? p.events.filter((e) => e.entityIds.includes(filter)) : p.events

  const addLane = () => {
    const lane: Lane = {
      id: uid('lane'),
      name: `Thread ${p.lanes.length + 1}`,
      color: SWATCHES[p.lanes.length % SWATCHES.length],
    }
    update((d) => void d.lanes.push(lane))
  }

  const createEvent = (laneId: string, start: number) => {
    const ev = newEvent(laneId, start)
    update((d) => void d.events.push(ev))
    setSel(ev.id)
  }

  const characters = p.entities.filter((e) => e.kind === 'character')

  return (
    <div className="tl">
      <div className="toolbar">
        <h1 className="display" style={{ fontSize: '1.3rem' }}>
          Timeline
        </h1>
        <GuideButton id="timeline" />
        <span className="faint small hide-sm">
          {p.events.length} events across {p.lanes.length} threads
        </span>
        <span className="spacer" />
        <select
          className="select"
          style={{ width: 'auto', height: '2.1rem' }}
          value={filter ?? ''}
          onChange={(e) => setFilter(e.target.value || null)}
          aria-label="Show events for"
        >
          <option value="">Everyone</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              Only {c.name}
            </option>
          ))}
        </select>
        <div className="seg">
          <button className={mode === 'visual' ? 'on' : ''} onClick={() => setMode('visual')} title="Visual timeline">
            <ChartGantt />
          </button>
          <button className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')} title="Chronological list">
            <List />
          </button>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => createEvent(p.lanes[0]?.id ?? addDefaultLane(), lastTime(p))}
        >
          <Plus /> Event
        </button>
      </div>
      <div className={`tl-body ${selected ? 'has-panel' : ''}`}>
        {mode === 'visual' ? (
          <VisualTimeline p={p} events={events} sel={sel} setSel={setSel} onCreate={createEvent} onAddLane={addLane} />
        ) : (
          <ListView p={p} events={events} sel={sel} setSel={setSel} />
        )}
        {selected && <EventPanel key={selected.id} ev={selected} p={p} onClose={() => setSel(null)} />}
      </div>
    </div>
  )
}

/** Adds the first thread, for a new event in a story without any; returns its id. */
function addDefaultLane() {
  const lane: Lane = { id: uid('lane'), name: 'Main plot', color: SWATCHES[0] }
  useStore.getState().update((d) => void d.lanes.push(lane))
  return lane.id
}

/** Just after the latest event, or the start of the last era when there are none. */
function lastTime(p: Project) {
  if (!p.events.length) return p.calendar.eras[p.calendar.eras.length - 1]?.start ?? 0
  return Math.max(...p.events.map((e) => e.end ?? e.start)) + 1
}
