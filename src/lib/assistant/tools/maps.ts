// Maps: reading them, painting hexes, marking places and drawing journeys. Hexes are given by column and row,
// as in the map files.

import type { Draft } from 'immer'
import {
  eraseTile,
  paintTile,
  placeLocation,
  putLabel,
  setEdge,
  startJourney,
  unplaceLocation,
} from '../../atlas/edits'
import { fromKey, toCell, toHex, type Side } from '../../atlas/hex'
import { bounds, newTileMap } from '../../atlas/tileMap'
import { TILES, tileById, type TileLayer } from '../../atlas/tiles'
import type { EdgeKind, Project, TileMap, WorldMap } from '../../types'
import { plural } from '../../util'
import { page } from '../page'
import { applyChange, find, ToolError, type Handler } from '../tool'

const CELLS_PER_PAGE = 500

const findMap = (p: Project, id: string) => find(p.maps, id, 'map', 'get_map')

function findTileMap(p: Project, id: string): TileMap {
  const map = findMap(p, id)
  if (map.kind !== 'tiles')
    throw new ToolError(`${map.name} is a picture map, which only the writer edits. Choose a hex map from get_map.`)
  return map
}

const entryName = (p: Project, id: string) => p.entities.find((e) => e.id === id)?.name

/** A hex key as column and row. */
const at = (key: string) => toCell(fromKey(key))

function listMaps(p: Project) {
  return {
    maps: p.maps.map((m: WorldMap) => ({
      mapId: m.id,
      name: m.name,
      kind: m.kind,
      places: m.kind === 'tiles' ? m.places.length : m.pins.length,
      journeys: m.journeys.length,
    })),
  }
}

/** Everything on a hex map but its painted hexes. */
function mapDetails(p: Project, m: TileMap) {
  return {
    bounds: bounds(m),
    places: m.places.map((x) => ({ locationId: x.locationId, name: entryName(p, x.locationId), ...at(x.at) })),
    labels: m.labels.map((l) => ({ text: l.text, ...at(l.at) })),
    edges: m.edges.map((e) => ({ ...at(e.at), side: e.side, river: !!e.river, road: !!e.road })),
    journeys: m.journeys.map((j) => ({
      journeyId: j.id,
      characterId: j.entityId,
      character: entryName(p, j.entityId),
      stops: j.stops.map((id) => ({ locationId: id, name: entryName(p, id) })),
    })),
  }
}

function getMap({ mapId, cursor }: { mapId?: string; cursor?: string }, p: Project) {
  if (!mapId) return listMaps(p)
  const map = findMap(p, mapId)
  if (map.kind !== 'tiles') {
    const { pins, journeys } = map
    return { mapId: map.id, name: map.name, kind: map.kind, pins, journeys }
  }
  const cells = Object.entries(map.cells)
    .map(([key, cell]) => ({ ...at(key), ...cell }))
    .toSorted((a, b) => a.row - b.row || a.col - b.col)
  const { items, ...rest } = page(cells, cursor, CELLS_PER_PAGE)
  return {
    mapId: map.id,
    name: map.name,
    kind: map.kind,
    // Sent once, with the first page of cells.
    ...(cursor === undefined ? mapDetails(p, map) : {}),
    cells: items,
    ...rest,
  }
}

const listTiles = () => ({ tiles: TILES.map(({ id, name, layer, group }) => ({ tileId: id, name, layer, group })) })

function saveMap({ mapId, name }: { mapId?: string; name: string }, p: Project) {
  const old = mapId ? findMap(p, mapId) : undefined
  const fresh = old ? undefined : newTileMap(name)
  const id = old?.id ?? fresh!.id
  const changed = applyChange(old ? `Renamed the map ${old.name} to ${name}` : `Added the map ${name}`, (d) => {
    if (fresh) d.maps.push(fresh)
    d.maps.find((m) => m.id === id)!.name = name
  })
  return { mapId: id, changed }
}

interface CellInput {
  col: number
  row: number
  terrain?: string
  feature?: string
}

/** The tile to paint on `layer`, or undefined to clear it. */
function tileFor(tileId: string, layer: TileLayer) {
  if (!tileId) return undefined
  const tile = tileById(tileId)
  if (!tile) throw new ToolError(`There is no tile "${tileId}". Take the tileId from list_tiles.`)
  if (tile.layer !== layer) throw new ToolError(`${tileId} is a ${tile.layer} tile; pass it as ${tile.layer}.`)
  return tile
}

function paintMap({ mapId, cells }: { mapId: string; cells: CellInput[] }, p: Project) {
  const map = findTileMap(p, mapId)
  const strokes = cells.flatMap(({ col, row, ...layers }) => {
    const given = Object.entries(layers) as [TileLayer, string][]
    if (!given.length) throw new ToolError(`The hex at col ${col}, row ${row} needs a terrain or a feature.`)
    return given.map(([layer, tileId]) => ({ hex: toHex({ col, row }), layer, tile: tileFor(tileId, layer) }))
  })
  const changed = applyChange(`Painted ${plural(cells.length, 'hex', 'hexes')} on ${map.name}`, (d) => {
    const m = d.maps.find((x) => x.id === mapId) as Draft<TileMap>
    for (const { hex, layer, tile } of strokes)
      if (tile) paintTile(m, hex, tile)
      else eraseTile(m, hex, layer)
  })
  return { changed }
}

interface PlaceInput {
  locationId: string
  col?: number
  row?: number
  remove?: boolean
}

interface AnnotateInput {
  mapId: string
  places?: PlaceInput[]
  labels?: { col: number; row: number; text: string }[]
  edges?: { col: number; row: number; side: Side; kind: EdgeKind; present: boolean }[]
}

function checkPlace(p: Project, map: TileMap, { locationId, col, row, remove }: PlaceInput) {
  if (remove) {
    if (!map.places.some((x) => x.locationId === locationId))
      throw new ToolError(`"${locationId}" has no marker on ${map.name}; get_map lists the places marked.`)
    return
  }
  const e = find(p.entities, locationId, 'codex entry', 'list_entries')
  if (e.kind !== 'location') throw new ToolError(`${e.name} is a ${e.kind}; only locations are marked on maps.`)
  if (col === undefined || row === undefined) throw new ToolError(`Marking ${e.name} needs col and row.`)
}

function annotateMap({ mapId, places = [], labels = [], edges = [] }: AnnotateInput, p: Project) {
  const map = findTileMap(p, mapId)
  if (!places.length && !labels.length && !edges.length) throw new ToolError('Give places, labels or edges to change.')
  for (const place of places) checkPlace(p, map, place)
  const changed = applyChange(`Marked up the map ${map.name}`, (d) => {
    const m = d.maps.find((x) => x.id === mapId) as Draft<TileMap>
    for (const { locationId, col, row, remove } of places)
      if (remove) unplaceLocation(m, locationId)
      else placeLocation(m, toHex({ col: col!, row: row! }), locationId)
    for (const { col, row, text } of labels) putLabel(m, toHex({ col, row }), text)
    for (const e of edges) setEdge(m, toHex(e), e.side, e.kind, e.present)
  })
  return { changed }
}

interface JourneyInput {
  mapId: string
  journeyId?: string
  characterId?: string
  stops?: string[]
  addStops?: string[]
}

function checkJourney(p: Project, map: TileMap, { journeyId, characterId, stops, addStops }: JourneyInput) {
  if (journeyId) find(map.journeys, journeyId, 'journey on this map', 'get_map')
  else if (!characterId) throw new ToolError('A new journey needs the characterId of whoever travels.')
  if (characterId) {
    const e = find(p.entities, characterId, 'codex entry', 'list_entries')
    if (e.kind !== 'character') throw new ToolError(`${e.name} is a ${e.kind}; journeys belong to characters.`)
  }
  if (stops && addStops) throw new ToolError('Give stops (the whole route) or addStops (more of it), not both.')
  const unmarked = [...(stops ?? []), ...(addStops ?? [])].find((id) => !map.places.some((x) => x.locationId === id))
  if (unmarked)
    throw new ToolError(`"${unmarked}" is not marked on ${map.name}. Mark it first with annotate_map (places).`)
}

function saveJourney(input: JourneyInput, p: Project) {
  const map = findTileMap(p, input.mapId)
  checkJourney(p, map, input)
  const { journeyId, characterId, stops, addStops } = input
  const who = entryName(p, characterId ?? map.journeys.find((j) => j.id === journeyId)!.entityId) ?? 'someone'
  let id = journeyId ?? ''
  const changed = applyChange(`${journeyId ? 'Updated' : 'Started'} the journey of ${who} on ${map.name}`, (d) => {
    const m = d.maps.find((x) => x.id === map.id) as Draft<TileMap>
    id ||= startJourney(m, characterId!, who)
    const journey = m.journeys.find((j) => j.id === id)!
    if (characterId) journey.entityId = characterId
    if (stops) journey.stops = stops
    if (addStops) journey.stops.push(...addStops)
  })
  return { journeyId: id, changed }
}

/** The handlers of the map tools. */
export const mapTools = {
  get_map: getMap,
  list_tiles: listTiles,
  save_map: saveMap,
  paint_map: paintMap,
  annotate_map: annotateMap,
  save_journey: saveJourney,
} satisfies Record<string, Handler>
