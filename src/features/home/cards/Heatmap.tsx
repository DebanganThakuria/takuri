import { fmtNum, plural, toISODate } from '../../../lib/util'

/** Twenty weeks of writing days, shaded by how close each came to the goal. */
export function Heatmap({ log, goal, now }: { log: Record<string, number>; goal: number; now: Date }) {
  const weeks = 20
  const end = now
  const start = new Date(end)
  start.setDate(end.getDate() - (weeks * 7 - 1) - end.getDay())
  const cells: { d: string; v: number }[] = []
  for (let i = 0; i < weeks * 7 + end.getDay() + 1; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    if (d > end) break
    const key = toISODate(d)
    cells.push({ d: key, v: log[key] ?? 0 })
  }
  const total = cells.reduce((n, c) => n + c.v, 0)
  const days = cells.filter((c) => c.v > 0).length
  return (
    <>
      <div className="heatmap" style={{ gridTemplateColumns: `repeat(${Math.ceil(cells.length / 7)}, 1fr)` }}>
        {cells.map((c) => {
          const lvl = c.v === 0 ? 0 : c.v < goal * 0.4 ? 1 : c.v < goal * 0.8 ? 2 : c.v < goal * 1.2 ? 3 : 4
          return <span key={c.d} className={`hm l${lvl}`} title={`${c.d}: ${fmtNum(c.v)} words`} />
        })}
      </div>
      <div className="faint small" style={{ marginTop: '0.7rem' }}>
        {fmtNum(total)} words on {plural(days, 'day')}.
      </div>
    </>
  )
}
