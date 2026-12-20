import type { EntityKind } from '../../lib/types'

/** The colour that marks each kind of codex entry in the tabs. */
export const KIND_ICON_COLOR: Record<EntityKind, string> = {
  character: '#D9616B',
  location: '#4DB3A0',
  item: '#5A9FD6',
  faction: '#C46FB0',
  lore: '#E3B04B',
}
