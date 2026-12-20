import type { BoardCard, Project } from '../../lib/types'
import { SWATCHES } from '../../lib/util'
import { STATUS_META } from '../../lib/model'

/** The text a card shows as its title: the note, or the name of what it pins. */
export function cardTitle(p: Project, c: BoardCard) {
  if (c.ref.type === 'note') return c.text ?? ''
  if (c.ref.type === 'entity') return p.entities.find((e) => e.id === c.ref.id)?.name
  if (c.ref.type === 'chapter') return p.chapters.find((e) => e.id === c.ref.id)?.title
  return p.events.find((e) => e.id === c.ref.id)?.title
}

/** Colours a card can be given from its toolbar. */
export const CARD_COLORS = ['#E3B04B', '#E8875B', '#D9616B', '#C46FB0', '#8D7BE0', '#5A9FD6', '#4DB3A0', '#8BBF5A']

/** A card's accent colour: its own if set, otherwise taken from what it pins. */
export function cardColor(p: Project, c: BoardCard) {
  if (c.color) return c.color
  if (c.ref.type === 'note') return CARD_COLORS[0]
  if (c.ref.type === 'entity') return p.entities.find((e) => e.id === c.ref.id)?.color ?? SWATCHES[0]
  if (c.ref.type === 'chapter') {
    const ch = p.chapters.find((e) => e.id === c.ref.id)
    return ch ? STATUS_META[ch.status].color : SWATCHES[0]
  }
  const ev = p.events.find((e) => e.id === c.ref.id)
  return ev?.color ?? p.lanes.find((l) => l.id === ev?.laneId)?.color ?? SWATCHES[0]
}
