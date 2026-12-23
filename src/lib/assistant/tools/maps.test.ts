import { beforeEach, describe, expect, it } from 'vitest'
import { call, change, entry, openSample, project, readRefusal, refusal, tileMap } from '../../../test/assistant'
import { key, toHex } from '../../atlas/hex'
import { TILES } from '../../atlas/tiles'
import { useStore } from '../../store'

beforeEach(() => void openSample())

const cellAt = (col: number, row: number) => tileMap().cells[key(toHex({ col, row }))]

/** Adds a picture map, which tools may rename but not draw on. */
function addPictureMap() {
  useStore
    .getState()
    .update((d) => void d.maps.push({ kind: 'image', id: 'map_old', name: 'Old', pins: [], journeys: [] }))
  return 'map_old'
}

const stops = () => tileMap().places.map((p) => p.locationId)

describe('get_map', () => {
  it('lists maps, then gives one with names and columns and rows', async () => {
    addPictureMap()
    const { maps } = await call<any>('get_map')
    expect(maps.map((m: any) => m.kind)).toEqual(['tiles', 'image'])
    const data = await call<any>('get_map', { mapId: tileMap().id })
    expect(data.places[0]).toEqual(expect.objectContaining({ name: expect.any(String), col: expect.any(Number) }))
    expect(data.journeys[0].stops[0].name).toEqual(expect.any(String))
    const [cell] = data.cells
    expect(cellAt(cell.col, cell.row)).toMatchObject({ terrain: cell.terrain })
    expect(await call<any>('get_map', { mapId: 'map_old' })).toMatchObject({ kind: 'image', pins: [] })
    expect(await readRefusal('get_map', { mapId: 'x' })).toContain('no map')
  })

  it('pages painted hexes, sending the rest once', async () => {
    useStore.getState().update((d) => {
      const m = d.maps[0]
      if (m.kind === 'tiles')
        for (let i = 0; i < 600; i++) m.cells[key(toHex({ col: i, row: 500 }))] = { terrain: 'ice' }
    })
    const mapId = tileMap().id
    const one = await call<any>('get_map', { mapId })
    const two = await call<any>('get_map', { mapId, cursor: one.nextCursor })
    expect(one.cells.length + two.cells.length).toBe(Object.keys(tileMap().cells).length)
    expect(two).not.toHaveProperty('places')
  })
})

describe('list_tiles', () => {
  it('lists every tile with its layer', async () => {
    const { tiles } = await call<any>('list_tiles')
    expect(tiles).toHaveLength(TILES.length)
    expect(tiles[0]).toEqual({ tileId: 'snow', name: 'Snow', layer: 'terrain', group: 'terrain' })
  })
})

describe('save_map', () => {
  it('creates and renames a map', async () => {
    const { mapId } = await change<any>('save_map', { name: 'Isles' })
    await change('save_map', { mapId, name: 'The Isles' })
    expect(project().maps.at(-1)).toMatchObject({ id: mapId, name: 'The Isles', kind: 'tiles' })
    expect(await refusal('save_map', { mapId: 'x', name: 'N' })).toContain('no map')
    expect(await refusal('save_map', {})).toContain('name is required')
  })
})

describe('paint_map', () => {
  it('paints and clears layers as one revertible change', async () => {
    const mapId = tileMap().id
    const before = tileMap()
    await change('paint_map', {
      mapId,
      cells: [
        { col: 40, row: 40, terrain: 'snow', feature: 'campfire' },
        { col: 41, row: 40, terrain: 'ice' },
      ],
    })
    expect(cellAt(40, 40)).toEqual({ terrain: 'snow', feature: 'campfire' })
    expect(useStore.getState().activity[0].summary).toBe(`Painted 2 hexes on ${before.name}`)
    await change('paint_map', {
      mapId,
      cells: [
        { col: 40, row: 40, feature: '' },
        { col: 41, row: 40, terrain: '' },
      ],
    })
    expect(cellAt(40, 40)).toEqual({ terrain: 'snow' })
    expect(cellAt(41, 40)).toBeUndefined()
    for (const a of useStore.getState().activity) useStore.getState().revertAssistant(a.id)
    expect(tileMap().cells).toEqual(before.cells)
  })

  it('refuses unknown tiles, the wrong layer, empty hexes and picture maps', async () => {
    const mapId = tileMap().id
    const bad = async (cell: object) => refusal('paint_map', { mapId, cells: [{ col: 0, row: 0, ...cell }] })
    expect(await bad({ terrain: 'lava' })).toContain('no tile "lava"')
    expect(await bad({ terrain: 'campfire' })).toContain('is a feature tile')
    expect(await bad({})).toContain('needs a terrain or a feature')
    expect(await refusal('paint_map', { mapId, cells: [] })).toContain('at least 1')
    expect(await refusal('paint_map', { mapId, cells: [{ col: 0.5, row: 0 }] })).toContain('integer')
    expect(await refusal('paint_map', { mapId: addPictureMap(), cells: [{ col: 0, row: 0 }] })).toContain('picture map')
    const cells = Array.from({ length: 501 }, (_, col) => ({ col, row: 0, terrain: 'ice' }))
    expect(await refusal('paint_map', { mapId, cells })).toContain('the limit is 500')
  })
})

describe('annotate_map', () => {
  it('marks places, labels hexes and draws rivers', async () => {
    const mapId = tileMap().id
    const { entryId } = await change<any>('save_entry', { kind: 'location', name: 'Ford' })
    await change('annotate_map', {
      mapId,
      places: [{ locationId: entryId, col: 9, row: 9 }],
      labels: [{ col: 9, row: 9, text: 'Shallows' }],
      edges: [{ col: 9, row: 9, side: 'w', kind: 'river', present: true }],
    })
    const at = key(toHex({ col: 9, row: 9 }))
    expect(tileMap().places).toContainEqual({ at, locationId: entryId })
    expect(tileMap().labels.find((l) => l.at === at)?.text).toBe('Shallows')
    expect(tileMap().edges).toContainEqual({ at: key(toHex({ col: 8, row: 9 })), side: 'e', river: true })
    await change('annotate_map', {
      mapId,
      places: [{ locationId: entryId, remove: true }],
      labels: [{ col: 9, row: 9, text: '' }],
      edges: [
        { col: 9, row: 9, side: 'w', kind: 'river', present: false },
        { col: 1, row: 1, side: 'e', kind: 'road', present: false },
      ],
    })
    expect(tileMap().places.some((p) => p.locationId === entryId)).toBe(false)
    expect(tileMap().labels.some((l) => l.at === at)).toBe(false)
    expect(tileMap().edges.some((e) => e.at === key(toHex({ col: 8, row: 9 })))).toBe(false)
  })

  it('refuses nothing to do, unknown or unmarked places and missing positions', async () => {
    const mapId = tileMap().id
    const place = async (p: object) => refusal('annotate_map', { mapId, places: [p] })
    expect(await refusal('annotate_map', { mapId })).toContain('Give places, labels or edges')
    expect(await place({ locationId: 'x', col: 0, row: 0 })).toContain('no codex entry')
    expect(await place({ locationId: entry('Sefa Marrow').id, col: 0, row: 0 })).toContain('only locations')
    expect(await place({ locationId: entry('Emberfall').id })).toContain('needs col and row')
    expect(await place({ locationId: 'x', remove: true })).toContain('has no marker')
  })
})

describe('save_journey', () => {
  it('starts a journey and adds to or replaces its stops', async () => {
    const mapId = tileMap().id
    const characterId = entry('Oduya Kest').id
    const [a, b] = stops()
    const { journeyId } = await change<any>('save_journey', { mapId, characterId, addStops: [a] })
    const made = () => tileMap().journeys.find((j) => j.id === journeyId)!
    await change('save_journey', { mapId, journeyId, addStops: [b, a] })
    expect(made()).toMatchObject({ entityId: characterId, stops: [a, b, a] })
    await change('save_journey', { mapId, journeyId, stops: [b], characterId: entry('Sefa Marrow').id })
    expect(made()).toMatchObject({ entityId: entry('Sefa Marrow').id, stops: [b] })
  })

  it('refuses unmarked stops and travellers that are not characters', async () => {
    const mapId = tileMap().id
    const characterId = entry('Sefa Marrow').id
    const journeyId = tileMap().journeys[0].id
    expect(await refusal('save_journey', { mapId })).toContain('needs the characterId')
    expect(await refusal('save_journey', { mapId, journeyId: 'x' })).toContain('no journey')
    expect(await refusal('save_journey', { mapId, characterId: 'x' })).toContain('no codex entry')
    expect(await refusal('save_journey', { mapId, characterId: entry('Emberfall').id })).toContain('belong to')
    expect(await refusal('save_journey', { mapId, characterId, stops: ['x'] })).toContain('is not marked')
    expect(await refusal('save_journey', { mapId, journeyId, stops: [], addStops: [] })).toContain('not both')
  })
})
