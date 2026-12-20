import { orderedChapters } from '../../lib/actions'
import type { ProgressEntry, Project } from '../../lib/types'

/** Line colours for a power system's stats, in order. */
export const STAT_COLORS = ['#5A9FD6', '#4DB3A0', '#E3B04B', '#C46FB0', '#8BBF5A', '#E8875B']

/** Progress entries in manuscript order; entries without a chapter come first. */
export function sortEntries(p: Project, list: ProgressEntry[]) {
  const order = new Map(orderedChapters(p).map((c, i) => [c.id, i]))
  return list.toSorted((a, b) => (order.get(a.chapterId ?? '') ?? 9999) - (order.get(b.chapterId ?? '') ?? 9999))
}
