import type { Lane, Project, TimelineEvent } from '../../lib/types'

/** Minimum height of a lane, in pixels. */
const LANE_H = 64
/** Height of one row of events within a lane. */
export const ROW_H = 50
/** Space above the first lane, for eras and tick labels. */
export const HEAD = 64
/** Width of the lane name column. */
export const LABEL_W = 180

/** A round tick interval (1, 2 or 5 times a power of ten) about 110 px apart at this zoom. */
export function niceStep(pxPerUnit: number) {
  const target = 110 / pxPerUnit
  const pow = Math.pow(10, Math.floor(Math.log10(target)))
  for (const m of [1, 2, 5, 10]) if (m * pow >= target) return m * pow
  return 10 * pow
}

/** The era a moment falls in, if any. */
export function eraAt(p: Project, t: number) {
  const eras = p.calendar.eras.toSorted((a, b) => a.start - b.start)
  let cur
  for (const e of eras) if (e.start <= t) cur = e
  return cur
}

/** Where events sit within their lanes. */
interface RowLayout {
  /** The row each event sits in within its lane. */
  pos: Map<string, { row: number }>
  /** How many rows each lane needs. */
  rows: Map<string, number>
}

/** Lays events out in rows within each lane so they do not overlap at this zoom. */
export function layoutRows(lanes: Lane[], events: TimelineEvent[], scale: number, min: number): RowLayout {
  const x = (t: number) => (t - min) * scale
  const pos = new Map<string, { row: number }>()
  const rows = new Map<string, number>()
  for (const lane of lanes) {
    const list = events.filter((e) => e.laneId === lane.id).toSorted((a, b) => a.start - b.start)
    const ends: number[] = []
    for (const e of list) {
      const left = x(e.start)
      const right = Math.max(x(e.end ?? e.start), left + Math.min(220, 40 + e.title.length * 7.5))
      let r = ends.findIndex((end) => end + 10 < left)
      if (r === -1) {
        r = ends.length
        ends.push(right)
      } else ends[r] = right
      pos.set(e.id, { row: r })
    }
    rows.set(lane.id, Math.max(1, ends.length))
  }
  return { pos, rows }
}

/** A lane's height: tall enough for all its rows. */
export function laneHeight(layout: RowLayout, laneId: string) {
  return Math.max(LANE_H, (layout.rows.get(laneId) ?? 1) * ROW_H + 14)
}

/** The top of each lane, and the total height of all lanes. */
export function laneTops(lanes: Lane[], layout: RowLayout) {
  const tops = new Map<string, number>()
  let y = HEAD
  for (const l of lanes) {
    tops.set(l.id, y)
    y += laneHeight(layout, l.id)
  }
  return { tops, total: y }
}

/** The lane under a vertical position on the canvas, or `fallback` if none is. */
export function laneAt(
  lanes: Lane[],
  layout: RowLayout,
  tops: Map<string, number>,
  y: number,
  fallback: string,
): string {
  let laneId = fallback
  for (const l of lanes) {
    const top = tops.get(l.id)!
    if (y >= top && y < top + laneHeight(layout, l.id)) laneId = l.id
  }
  return laneId
}
