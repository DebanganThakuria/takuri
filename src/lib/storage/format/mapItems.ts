// The lists in a map file's front matter: places, labels, edges and journeys. Every item is checked; a bad one
// is dropped with a warning, and fields Takuri does not know are kept in `rest`.

import type { MapEdge, TileMap } from '../../types'
import { list, objects, restOf, str } from './common'
import { keyOf } from './mapShared'

const MAX_LABEL = 200
const DEFAULT_JOURNEY_COLOR = '#E8875B'
const EDGE_SIDES = ['e', 'ne', 'nw']

/** The unknown fields of an item as a `rest` property, or nothing. */
const restField = (item: Record<string, unknown>, known: string[]) => {
  const rest = restOf(item, known)
  return rest ? { rest } : {}
}

/** Read the four lists of `data` into `map`. */
export function readMapItems(data: Record<string, unknown>, map: TileMap, warnings: string[]): void {
  const noPosition = (what: string) => warnings.push(`${what} has no valid position and was ignored`)
  const repeats = (what: string) => warnings.push(`${what} repeats an earlier one and was ignored`)

  const placedAt = new Set<string>()
  const placedLocations = new Set<string>()
  for (const p of objects(data.places, 'places', warnings)) {
    const at = keyOf(p.at)
    const locationId = str(p.location)
    if (!at) noPosition('A place')
    else if (placedAt.has(at) || placedLocations.has(locationId)) repeats('A place')
    else {
      placedAt.add(at)
      placedLocations.add(locationId)
      map.places.push({ at, locationId, ...restField(p, ['at', 'location']) })
    }
  }

  const labelIds = new Set<string>()
  for (const [i, l] of objects(data.labels, 'labels', warnings).entries()) {
    const at = keyOf(l.at)
    const id = str(l.id) || `lbl_${i + 1}`
    if (!at) noPosition('A label')
    else if (labelIds.has(id)) repeats('A label')
    else {
      labelIds.add(id)
      const text = str(l.text)
      if (text.length > MAX_LABEL) warnings.push(`label ${id} was cut to ${MAX_LABEL} characters`)
      map.labels.push({ id, at, text: text.slice(0, MAX_LABEL), ...restField(l, ['id', 'at', 'text']) })
    }
  }

  for (const e of objects(data.edges, 'edges', warnings)) {
    const at = keyOf(e.at)
    const side = str(e.side)
    if (!at || !EDGE_SIDES.includes(side)) noPosition('An edge')
    else
      map.edges.push({
        at,
        side: side as MapEdge['side'],
        ...(e.river ? { river: true } : {}),
        ...(e.road ? { road: true } : {}),
        ...restField(e, ['at', 'side', 'river', 'road']),
      })
  }

  const journeyIds = new Set<string>()
  for (const [i, j] of objects(data.journeys, 'journeys', warnings).entries()) {
    const id = str(j.id) || `jrn_${i + 1}`
    if (journeyIds.has(id)) {
      repeats('A journey')
      continue
    }
    journeyIds.add(id)
    const wanted = str(j.color, DEFAULT_JOURNEY_COLOR)
    const isHexColor = /^#[0-9a-f]{6}$/i.test(wanted)
    if (!isHexColor) warnings.push(`journey ${id} has a colour that is not #rrggbb, using the default`)
    map.journeys.push({
      id,
      entityId: str(j.character),
      color: isHexColor ? wanted : DEFAULT_JOURNEY_COLOR,
      stops: list<unknown>(j.stops).map((s) => str(s)),
      ...restField(j, ['id', 'character', 'color', 'stops']),
    })
  }
}
