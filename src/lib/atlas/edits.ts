// Changes to one tile map inside a store draft. The writer's actions and the assistant's tools share them.

import type { Draft } from 'immer'
import type { EdgeKind, TileCell, TileMap } from '../types'
import { pickColor, uid } from '../util'
import { key, ownedEdge, type Hex, type Side } from './hex'
import type { TileDef, TileLayer } from './tiles'

/** Take `layer` off a cell of `cells`; a cell left with nothing is dropped. */
function removeLayer(cells: Record<string, TileCell>, k: string, layer: TileLayer) {
  if (!cells[k]) return
  delete cells[k][layer]
  if (!cells[k].terrain && !cells[k].feature) delete cells[k]
}

/** Take `layer` off an unknown tile of the map; the map's unknown table goes when it is empty. */
function removeUnknown(m: Draft<TileMap>, k: string, layer: TileLayer) {
  if (!m.unknown) return
  removeLayer(m.unknown, k, layer)
  if (!Object.keys(m.unknown).length) delete m.unknown
}

/** Paint one layer of a hex with a tile, replacing an unknown tile there. */
export function paintTile(m: Draft<TileMap>, hex: Hex, tile: TileDef) {
  const k = key(hex)
  ;(m.cells[k] ??= {})[tile.layer] = tile.id
  removeUnknown(m, k, tile.layer)
}

/** Empty one layer of a hex, known or unknown; a cell left with nothing is dropped. */
export function eraseTile(m: Draft<TileMap>, hex: Hex, layer: TileLayer) {
  const k = key(hex)
  removeLayer(m.cells, k, layer)
  removeUnknown(m, k, layer)
}

/** Mark a location on a hex. A location has one marker per map (marking again moves it); a hex holds one. */
export function placeLocation(m: Draft<TileMap>, hex: Hex, locationId: string) {
  const k = key(hex)
  m.places = m.places.filter((p) => p.locationId !== locationId && p.at !== k)
  m.places.push({ at: k, locationId })
}

/** Take a location's marker off the map, along with its journey stops. */
export function unplaceLocation(m: Draft<TileMap>, locationId: string) {
  m.places = m.places.filter((p) => p.locationId !== locationId)
  for (const j of m.journeys) j.stops = j.stops.filter((s) => s !== locationId)
}

/** Put a label on a hex, replacing the one there; empty text removes it. */
export function putLabel(m: Draft<TileMap>, hex: Hex, text: string) {
  const k = key(hex)
  const t = text.trim()
  const old = m.labels.find((l) => l.at === k)
  if (old && t) old.text = t
  else if (old) m.labels = m.labels.filter((l) => l !== old)
  else if (t) m.labels.push({ id: uid('lbl'), at: k, text: t })
}

/** Add or remove a river or road on a hex side; the edge is stored once, on the hex that owns it. */
export function setEdge(m: Draft<TileMap>, hex: Hex, side: Side, kind: EdgeKind, present: boolean) {
  const owned = ownedEdge(hex, side)
  const k = key(owned.at)
  let e = m.edges.find((x) => x.at === k && x.side === owned.side)
  if (!e) {
    if (!present) return
    m.edges.push((e = { at: k, side: owned.side }))
  }
  if (present) e[kind] = true
  else delete e[kind]
  if (!e.river && !e.road) m.edges = m.edges.filter((x) => x !== e)
}

/** Add an empty journey for a character, coloured after their name, and return its id. */
export function startJourney(m: Draft<TileMap>, entityId: string, name: string) {
  const id = uid('jrn')
  m.journeys.push({ id, entityId, color: pickColor(name), stops: [] })
  return id
}
