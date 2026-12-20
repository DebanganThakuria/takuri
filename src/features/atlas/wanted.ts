// The list of places to put on a map, kept on this device beside the story.

import { readLocalJson } from '../../lib/localJson'

/** What the writer still means to place on a map. */
export interface Wanted {
  /** Codex locations to place. */
  locations: string[]
  /** Pins from an old image map that are not in the codex: shown by label only. */
  labels: string[]
}

const storeKey = (mapId: string) => `takuri:toplace:${mapId}`

/** Read the list for a map; anything unreadable counts as empty. */
export const readWanted = (mapId: string): Wanted => {
  const saved = (readLocalJson(storeKey(mapId)) ?? {}) as Partial<Wanted>
  return { locations: saved.locations ?? [], labels: saved.labels ?? [] }
}

/** Remember what to place on a map; the list lives on this device and is not part of the story. */
export function saveWanted(mapId: string, wanted: Wanted): void {
  localStorage.setItem(storeKey(mapId), JSON.stringify(wanted))
}
