// Store actions for tile maps. Each is a thin wrapper over the store's `update`, so undo and save come for free.

import type { Draft } from 'immer'
import { undoToast } from '../actions'
import { useStore } from '../store'
import type { EdgeKind, Project, TileCell, TileMap } from '../types'
import { pickColor, uid } from '../util'
import { key, ownedEdge, type Hex, type Side } from './hex'
import { tileById, type TileLayer } from './tiles'

const edit = (mapId: string, fn: (m: Draft<TileMap>, d: Draft<Project>) => void, tag?: string, untimed = false) =>
  useStore.getState().update(
    (d) => {
      const m = d.maps.find((x) => x.id === mapId)
      if (m?.kind === 'tiles') fn(m, d)
    },
    tag,
    { untimed },
  )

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

const tileMapOf = (mapId: string) => {
  const m = useStore.getState().project?.maps.find((x) => x.id === mapId)
  return m?.kind === 'tiles' ? m : undefined
}

/** Paint hexes with a tile: terrain tiles set the terrain, feature tiles the feature. One stroke is one undo step. */
export function paintCells(mapId: string, hexes: Hex[], tileId: string, strokeId: string): void {
  const tile = tileById(tileId)
  if (!tile) return
  edit(
    mapId,
    (m) => {
      for (const h of hexes) {
        const k = key(h)
        ;(m.cells[k] ??= {})[tile.layer] = tile.id
        removeUnknown(m, k, tile.layer)
      }
    },
    `paint:${strokeId}`,
    true,
  )
}

/** Empty one layer of a hex (a cell left with nothing is dropped; an unknown tile there goes too) and offer Undo. */
export function clearLayer(mapId: string, at: Hex, layer: TileLayer): void {
  const k = key(at)
  const m = tileMapOf(mapId)
  const id = m?.cells[k]?.[layer]
  const raw = m?.unknown?.[k]?.[layer]
  if (!m || !(id || raw)) return
  edit(mapId, (t) => {
    if (id) removeLayer(t.cells, k, layer)
    else removeUnknown(t, k, layer)
  })
  undoToast(id ? `Removed ${tileById(id)?.name ?? 'tile'}` : 'Removed unknown tile')
}

/** Replace the tile in the same layer of a hex that already has one; markers on the hex stay. */
export function swapLayer(mapId: string, at: Hex, tileId: string): void {
  const tile = tileById(tileId)
  const k = key(at)
  if (!tile || !tileMapOf(mapId)?.cells[k]?.[tile.layer]) return
  edit(mapId, (m) => void (m.cells[k][tile.layer] = tile.id))
}

/** Link a hex to a codex location. A location has one marker per map (marking again moves it); a hex holds one. */
export function markPlace(mapId: string, at: Hex, locationId: string): void {
  const k = key(at)
  edit(mapId, (m) => {
    m.places = m.places.filter((p) => p.locationId !== locationId && p.at !== k)
    m.places.push({ at: k, locationId })
  })
}

/** Take a location off the map, along with its journey stops, and offer Undo. */
export function unmarkPlace(mapId: string, locationId: string): void {
  if (!tileMapOf(mapId)?.places.some((p) => p.locationId === locationId)) return
  edit(mapId, (m) => {
    m.places = m.places.filter((p) => p.locationId !== locationId)
    for (const j of m.journeys) j.stops = j.stops.filter((s) => s !== locationId)
  })
  undoToast('Removed the marker')
}

/** Append a marked place to a journey; stops may repeat. */
export function addJourneyStop(mapId: string, journeyId: string, locationId: string): void {
  if (!tileMapOf(mapId)?.places.some((p) => p.locationId === locationId)) return
  edit(mapId, (m) => void m.journeys.find((j) => j.id === journeyId)?.stops.push(locationId))
}

/** Begin an empty journey for a character and return its id. */
export function addJourney(mapId: string, entityId: string): string {
  const id = uid('jrn')
  const name = useStore.getState().project?.entities.find((e) => e.id === entityId)?.name ?? entityId
  edit(mapId, (m) => void m.journeys.push({ id, entityId, color: pickColor(name), stops: [] }))
  return id
}

/** Take one stop out of a journey, offering Undo; the places stay marked. */
export function removeJourneyStop(mapId: string, journeyId: string, index: number): void {
  const locationId = tileMapOf(mapId)?.journeys.find((j) => j.id === journeyId)?.stops[index]
  if (!locationId) return
  edit(mapId, (m) => void m.journeys.find((j) => j.id === journeyId)?.stops.splice(index, 1))
  const name = useStore.getState().project?.entities.find((e) => e.id === locationId)?.name ?? '?'
  undoToast(`Removed ${name} from the journey`)
}

/** Remove a journey and its stops; the places stay marked. Callers ask first. */
export function deleteJourney(mapId: string, journeyId: string): void {
  edit(mapId, (m) => void (m.journeys = m.journeys.filter((j) => j.id !== journeyId)))
}

/** Put a label on a hex, replacing the one there; empty text removes it. */
export function setLabel(mapId: string, at: Hex, text: string): void {
  const k = key(at)
  const t = text.trim()
  edit(mapId, (m) => {
    m.labels = m.labels.filter((l) => l.at !== k)
    if (t) m.labels.push({ id: uid('lbl'), at: k, text: t })
  })
}

/** Toggle a river or road on a hex side; the edge is stored once, on the hex that owns it. */
export function toggleEdge(mapId: string, at: Hex, side: Side, kind: EdgeKind): void {
  const owned = ownedEdge(at, side)
  const k = key(owned.at)
  edit(mapId, (m) => {
    let e = m.edges.find((x) => x.at === k && x.side === owned.side)
    if (!e) m.edges.push((e = { at: k, side: owned.side }))
    if (e[kind]) delete e[kind]
    else e[kind] = true
    if (!e.river && !e.road) m.edges = m.edges.filter((x) => x !== e)
  })
}

/** Wipe everything painted and placed on a map; the map itself stays. Callers ask first. */
export function clearMap(mapId: string): void {
  const m = tileMapOf(mapId)
  if (!m) return
  edit(mapId, (t) => {
    t.cells = {}
    t.unknown = undefined
    t.places = []
    t.labels = []
    t.edges = []
    t.journeys = []
  })
  undoToast(`Cleared ${m.name}`)
}
