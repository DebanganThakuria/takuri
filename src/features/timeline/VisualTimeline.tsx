import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Ellipsis, Plus, Scan, ZoomIn, ZoomOut } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { useStore } from '../../lib/store'
import type { Lane, Project, TimelineEvent } from '../../lib/types'
import { clamp } from '../../lib/util'
import { useMenu, usePrompt } from '../../components/ui'
import { formatTime } from '../../lib/files'
import { EventMarker } from './EventMarker'
import { laneMenuItems } from './laneMenu'
import { HEAD, LABEL_W, ROW_H, laneAt, laneHeight, laneTops, layoutRows, niceStep } from './layout'

/** The zoomable canvas: eras, ticks, one row per thread, and draggable events. */
export function VisualTimeline({
  p,
  events,
  sel,
  setSel,
  onCreate,
  onAddLane,
}: {
  p: Project
  events: TimelineEvent[]
  sel: string | null
  setSel: (id: string | null) => void
  onCreate: (lane: string, t: number) => void
  onAddLane: () => void
}) {
  const update = useStore((s) => s.update)
  const scroller = useRef<HTMLDivElement>(null)
  const menu = useMenu()
  const prompt = usePrompt()
  const [ppu, setPpu] = useState(() => Number(localStorage.getItem(`takuri:tlzoom:${p.id}`)) || 0)
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; laneId: string } | null>(null)

  // Keep the selected event clear of the edit panel on the right.
  useEffect(() => {
    const el = scroller.current
    const node = sel ? el?.querySelector<HTMLElement>('.tl-ev.sel') : null
    if (!el || !node) return
    const box = el.getBoundingClientRect()
    const r = node.getBoundingClientRect()
    const visibleRight = box.right - Math.min(360, box.width - 32) - 48
    if (r.right > visibleRight) el.scrollBy({ left: r.right - visibleRight, behavior: 'smooth' })
  }, [sel])

  const [min, max] = useMemo(() => {
    const times = [...p.events.flatMap((e) => [e.start, e.end ?? e.start]), ...p.calendar.eras.map((e) => e.start)]
    if (!times.length) return [0, 20]
    let a = Math.min(...times)
    let b = Math.max(...times)
    if (b - a < 10) b = a + 10
    const pad = (b - a) * 0.08
    a -= pad
    b += pad
    return [a, b]
  }, [p.events, p.calendar.eras])

  // Fit to width on first render.
  useEffect(() => {
    if (ppu) return
    const w = (scroller.current?.clientWidth ?? 1000) - LABEL_W - 40
    setPpu(clamp(w / (max - min), 0.5, 4000))
  }, [ppu, min, max])
  useEffect(() => {
    if (ppu) localStorage.setItem(`takuri:tlzoom:${p.id}`, String(ppu))
  }, [ppu, p.id])

  const scale = ppu || 10
  const width = (max - min) * scale + 200
  const x = (t: number) => (t - min) * scale
  const tAt = (px: number) => px / scale + min

  const zoomBy = (f: number, anchorPx?: number) => {
    const el = scroller.current
    if (!el) return
    const anchor = anchorPx ?? el.clientWidth / 2
    const tAnchor = tAt(el.scrollLeft + anchor - LABEL_W)
    const next = clamp(scale * f, 0.2, 5000)
    setPpu(next)
    requestAnimationFrame(() => {
      el.scrollLeft = (tAnchor - min) * next - anchor + LABEL_W
    })
  }
  const fit = () => {
    const w = (scroller.current?.clientWidth ?? 1000) - LABEL_W - 40
    setPpu(clamp(w / (max - min), 0.2, 5000))
    scroller.current?.scrollTo({ left: 0 })
  }

  // Cmd/Ctrl + wheel zooms around the pointer. Re-bound each render so it sees the current scale.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const layout = useMemo(() => layoutRows(p.lanes, events, scale, min), [p.lanes, events, scale, min])
  const laneTop = useMemo(() => laneTops(p.lanes, layout), [p.lanes, layout])

  const step = niceStep(scale)
  const ticks: number[] = []
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) ticks.push(Math.round(t * 1e6) / 1e6)

  const eras = p.calendar.eras.toSorted((a, b) => a.start - b.start)

  /** The lane under the pointer, by its position on the scrolled canvas. */
  const laneUnder = (clientY: number, fallback: string) => {
    const r = scroller.current!.getBoundingClientRect()
    const yIn = clientY - r.top + scroller.current!.scrollTop
    return laneAt(p.lanes, layout, laneTop.tops, yIn, fallback)
  }

  const startDrag = (e: PointerEvent, ev: TimelineEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const sx = e.clientX
    const sy = e.clientY
    let moved = false
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => {
      const dx = m.clientX - sx
      const dy = m.clientY - sy
      if (!moved && Math.hypot(dx, dy) < 4) return
      moved = true
      setDrag({ id: ev.id, dx, dy, laneId: laneUnder(m.clientY, ev.laneId) })
    }
    const up = (m: globalThis.PointerEvent) => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      setDrag(null)
      if (!moved) {
        setSel(ev.id)
        return
      }
      const dt = (m.clientX - sx) / scale
      const snap = step / 10
      const laneId = laneUnder(m.clientY, ev.laneId)
      update((d) => {
        const target = d.events.find((y) => y.id === ev.id)
        if (!target) return
        const ns = Math.round((target.start + dt) / snap) * snap
        const delta = ns - target.start
        target.start = Math.round(ns * 1000) / 1000
        if (target.end !== undefined) target.end = Math.round((target.end + delta) * 1000) / 1000
        target.laneId = laneId
      })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const laneMenu = (el: HTMLElement, lane: Lane, i: number) => menu.openAt(el, laneMenuItems(p, lane, i, prompt.ask))

  return (
    <div className="tl-visual">
      <div className="tl-zoom">
        <button className="icon-btn" onClick={() => zoomBy(1 / 1.5)} title="Zoom out">
          <ZoomOut />
        </button>
        <button className="icon-btn" onClick={fit} title="Fit everything">
          <Scan />
        </button>
        <button className="icon-btn" onClick={() => zoomBy(1.5)} title="Zoom in (or ⌘ + scroll)">
          <ZoomIn />
        </button>
      </div>
      <div className="tl-scroll" ref={scroller}>
        <div className="tl-canvas" style={{ width: width + LABEL_W, height: laneTop.total + 70 }}>
          <div className="tl-eras" style={{ left: LABEL_W }}>
            {eras.map((era, i) => {
              const l = Math.max(0, x(era.start))
              const r = i < eras.length - 1 ? x(eras[i + 1].start) : width
              return (
                <div
                  key={era.id}
                  className="tl-era"
                  style={{ left: l, width: Math.max(0, r - l), '--c': era.color } as CSSProperties}
                >
                  <span>{era.name}</span>
                </div>
              )
            })}
          </div>
          <div className="tl-ticks" style={{ left: LABEL_W }}>
            {ticks.map((t) => (
              <div key={t} className="tl-tick" style={{ left: x(t), height: laneTop.total + 40 }}>
                <span>{formatTime(t)}</span>
              </div>
            ))}
          </div>
          <div className="tl-labels" style={{ height: laneTop.total + 70 }}>
            {p.lanes.map((lane, i) => (
              <div
                key={lane.id}
                className="tl-lane-label"
                style={
                  {
                    top: laneTop.tops.get(lane.id)!,
                    height: laneHeight(layout, lane.id),
                    '--c': lane.color,
                  } as CSSProperties
                }
              >
                <span className="lane-swatch" />
                <span className="grow truncate">{lane.name}</span>
                <button
                  className="icon-btn sm"
                  onClick={(e) => laneMenu(e.currentTarget, lane, i)}
                  aria-label={`Options for ${lane.name}`}
                >
                  <Ellipsis />
                </button>
              </div>
            ))}
          </div>
          {p.lanes.map((lane) => (
            <div
              key={lane.id}
              className={`tl-lane ${drag?.laneId === lane.id ? 'drop' : ''}`}
              style={
                {
                  top: laneTop.tops.get(lane.id)!,
                  height: laneHeight(layout, lane.id),
                  '--c': lane.color,
                } as CSSProperties
              }
              onDoubleClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                const t = tAt(e.clientX - r.left)
                onCreate(lane.id, Math.round(t * 10) / 10)
              }}
              title="Double-click to add an event here"
            />
          ))}
          <button className="tl-add-lane" style={{ top: laneTop.total + 10 }} onClick={onAddLane}>
            <Plus size={14} /> Add a thread
          </button>
          {events.map((ev) => {
            const lane = p.lanes.find((l) => l.id === ev.laneId)
            if (!lane) return null
            const row = layout.pos.get(ev.id)?.row ?? 0
            return (
              <EventMarker
                key={ev.id}
                p={p}
                ev={ev}
                color={ev.color ?? lane.color}
                left={LABEL_W + x(ev.start)}
                top={laneTop.tops.get(lane.id)! + 8 + row * ROW_H}
                span={ev.end !== undefined ? Math.max(6, x(ev.end) - x(ev.start)) : 0}
                selected={sel === ev.id}
                drag={drag?.id === ev.id ? drag : null}
                onPointerDown={(e) => startDrag(e, ev)}
                onSelect={() => setSel(ev.id)}
              />
            )
          })}
          {p.lanes.length === 0 && (
            <div className="empty" style={{ position: 'absolute', top: HEAD + 20, left: LABEL_W, right: 0 }}>
              <Spot kind="timeline" />
              <h3>No threads yet</h3>
              <p>A thread is a row on the timeline: a character, a kingdom, a war.</p>
              <button className="btn btn-primary" onClick={onAddLane}>
                <Plus /> Add a thread
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="tl-hint faint tiny hide-sm">
        Double-click a row to add an event · drag events to move them · ⌘ + scroll to zoom
      </div>
      {menu.node}
      {prompt.node}
    </div>
  )
}
