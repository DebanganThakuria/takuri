import { toISODate } from '../../lib/util'

/** Days in a row with writing, counting back from today (or yesterday, if today is still empty). */
export function streakOf(log: Record<string, number>, now: Date) {
  let n = 0
  const d = new Date(now)
  if (!log[toISODate(now)]) d.setDate(d.getDate() - 1)
  for (;;) {
    if ((log[toISODate(d)] ?? 0) > 0) {
      n++
      d.setDate(d.getDate() - 1)
    } else break
  }
  return n
}
