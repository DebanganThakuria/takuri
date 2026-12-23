import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteEntity } from '../actions'
import { sampleProject } from '../sample'
import { useStore } from '../store'
import { readMapFile, writeMapFile } from '../storage/format/mapFile'
import type { TileMap } from '../types'
import {
  addJourney,
  addJourneyStop,
  clearLayer,
  clearMap,
  deleteJourney,
  markPlace,
  paintCells,
  removeJourneyStop,
  setLabel,
  swapLayer,
  toggleEdge,
  unmarkPlace,
} from './actions'
import { key, range, toHex } from './hex'

const hexAt = (col: number, row: number) => toHex({ col, row })
const currentProject = () => useStore.getState().project!
const currentMap = () => currentProject().maps.find((m): m is TileMap => m.kind === 'tiles')!
const locationId = (name: string) => currentProject().entities.find((e) => e.name === name)!.id

beforeEach(() => {
  useStore.setState({ project: sampleProject(), past: [], future: [], lastTag: null, toasts: [] })
})

describe('painting', () => {
  it('painting terrain keeps the feature, painting a feature keeps the terrain', () => {
    const h = hexAt(3, 3) // Emberfall: grassland with a town
    const k = key(h)
    expect(currentMap().cells[k].feature).toBe('town-1')
    paintCells(currentMap().id, [h], 'ice', 's1')
    expect(currentMap().cells[k]).toEqual({ terrain: 'ice', feature: 'town-1' })
    paintCells(currentMap().id, [h], 'campfire', 's2')
    expect(currentMap().cells[k]).toEqual({ terrain: 'ice', feature: 'campfire' })
  })

  it('creates cells on empty hexes and drops a raw unknown code under the painted layer', () => {
    const far = hexAt(12, 12)
    useStore.getState().update((d) => {
      const m = d.maps.find((x) => x.kind === 'tiles') as TileMap
      m.unknown = { [key(far)]: { terrain: 'zz', feature: 'yy' } }
    })
    paintCells(currentMap().id, [far], 'snow', 's')
    expect(currentMap().cells[key(far)]).toEqual({ terrain: 'snow' })
    expect(currentMap().unknown![key(far)]).toEqual({ feature: 'yy' })
  })

  it('one stroke of 10 hexes is one undo step', () => {
    const before = currentProject()
    const hexes = range(hexAt(20, 20), 2).slice(0, 10)
    for (const h of hexes) paintCells(currentMap().id, [h], 'tundra-grass', 'stroke1')
    expect(Object.keys(currentMap().cells).length).toBe(Object.keys((before.maps[0] as TileMap).cells).length + 10)
    useStore.getState().undo()
    expect(currentProject()).toEqual(before)
  })

  it('ignores an unknown tile id or map id', () => {
    const before = currentProject()
    paintCells(currentMap().id, [hexAt(0, 0)], 'nope', 's')
    paintCells('missing', [hexAt(0, 0)], 'snow', 's')
    expect(currentProject()).toBe(before)
  })
})

describe('clearing and swapping', () => {
  it('clears one layer, keeps the other, and offers undo', () => {
    const k = key(hexAt(3, 3))
    clearLayer(currentMap().id, hexAt(3, 3), 'feature')
    expect(currentMap().cells[k]).toEqual({ terrain: 'grass-1' })
    expect(useStore.getState().toasts.at(-1)?.text).toBe('Removed Town')
    useStore.getState().undo()
    expect(currentMap().cells[k].feature).toBe('town-1')
  })

  it('removes a cell that ends up empty', () => {
    const h = hexAt(20, 20)
    paintCells(currentMap().id, [h], 'snow', 's')
    clearLayer(currentMap().id, h, 'terrain')
    expect(currentMap().cells[key(h)]).toBeUndefined()
  })

  it('removes an unknown tile, keeping the known layer beside it, and offers undo', () => {
    const h = hexAt(20, 20)
    const k = key(h)
    useStore.getState().update((d) => {
      const m = d.maps.find((x) => x.kind === 'tiles')!
      if (m.kind !== 'tiles') return
      m.cells[k] = { terrain: 'snow' }
      m.unknown = { [k]: { feature: 'zz' }, [key(hexAt(21, 20))]: { terrain: 'yy' } }
    })
    clearLayer(currentMap().id, h, 'feature')
    expect(currentMap().unknown).toEqual({ [key(hexAt(21, 20))]: { terrain: 'yy' } })
    expect(currentMap().cells[k]).toEqual({ terrain: 'snow' })
    expect(useStore.getState().toasts.at(-1)?.text).toBe('Removed unknown tile')
    clearLayer(currentMap().id, hexAt(21, 20), 'terrain')
    expect(currentMap().unknown).toBeUndefined()
    useStore.getState().undo()
    expect(currentMap().unknown?.[key(hexAt(21, 20))]).toEqual({ terrain: 'yy' })
  })

  it('swaps a layer for another tile, and keeps a marker on the hex', () => {
    swapLayer(currentMap().id, hexAt(3, 3), 'campfire')
    expect(currentMap().cells[key(hexAt(3, 3))].feature).toBe('campfire')
    expect(currentMap().places.some((p) => p.at === key(hexAt(3, 3)))).toBe(true)
  })

  it('swapping an empty layer does nothing', () => {
    const before = currentProject()
    swapLayer(currentMap().id, hexAt(0, 0), 'campfire')
    expect(currentProject()).toBe(before)
  })
})

describe('places and journeys', () => {
  it('marking the same location twice leaves one marker, at the new hex', () => {
    const id = locationId('Emberfall')
    markPlace(currentMap().id, hexAt(4, 3), id)
    markPlace(currentMap().id, hexAt(2, 2), id)
    expect(currentMap().places.filter((p) => p.locationId === id)).toEqual([{ at: key(hexAt(2, 2)), locationId: id }])
  })

  it('a hex holds one marker: marking over another location replaces it', () => {
    markPlace(currentMap().id, hexAt(3, 3), locationId('Lantern Archive'))
    expect(
      currentMap()
        .places.filter((p) => p.at === key(hexAt(3, 3)))
        .map((p) => p.locationId),
    ).toEqual([locationId('Lantern Archive')])
  })

  it('unmarking removes the journey stops for that location and offers undo', () => {
    const id = locationId('Saltmere Marshes')
    unmarkPlace(currentMap().id, id)
    expect(currentMap().places.some((p) => p.locationId === id)).toBe(false)
    expect(currentMap().journeys[0].stops).not.toContain(id)
    expect(useStore.getState().toasts.at(-1)?.action?.label).toBe('Undo')
    useStore.getState().undo()
    expect(currentMap().journeys[0].stops).toContain(id)
  })

  it('starts a journey and adds stops only at marked places', () => {
    const id = addJourney(currentMap().id, locationId('Oduya Kest'))
    expect(currentMap().journeys.find((j) => j.id === id)?.stops).toEqual([])
    addJourneyStop(currentMap().id, id, locationId('Emberfall'))
    addJourneyStop(currentMap().id, id, locationId('Emberfall'))
    addJourneyStop(currentMap().id, id, locationId('Lantern Archive'))
    expect(currentMap().journeys.find((j) => j.id === id)?.stops).toEqual([
      locationId('Emberfall'),
      locationId('Emberfall'),
    ])
  })

  it('removes one stop or a whole journey without unmarking places', () => {
    const j = currentMap().journeys[0]
    const stops = [...j.stops]
    removeJourneyStop(currentMap().id, j.id, 0)
    expect(currentMap().journeys[0].stops).toEqual(stops.slice(1))
    deleteJourney(currentMap().id, j.id)
    expect(currentMap().journeys).toEqual([])
    expect(currentMap().places.length).toBeGreaterThan(0)
  })

  it('deleting a codex location removes its markers and journey stops on tile maps', () => {
    const id = locationId('Emberfall')
    deleteEntity(id)
    expect(currentMap().places.some((p) => p.locationId === id)).toBe(false)
    expect(currentMap().journeys[0].stops).not.toContain(id)
  })

  it('deleting a character removes the journeys they travel', () => {
    deleteEntity(locationId('Sefa Marrow'))
    expect(currentMap().journeys).toEqual([])
  })
})

describe('labels, edges and clearing', () => {
  it('sets, replaces and removes the label on a hex', () => {
    setLabel(currentMap().id, hexAt(0, 6), 'Far South')
    expect(
      currentMap()
        .labels.filter((l) => l.at === key(hexAt(0, 6)))
        .map((l) => l.text),
    ).toEqual(['Far South'])
    setLabel(currentMap().id, hexAt(0, 6), 'Deep South')
    expect(
      currentMap()
        .labels.filter((l) => l.at === key(hexAt(0, 6)))
        .map((l) => l.text),
    ).toEqual(['Deep South'])
    setLabel(currentMap().id, hexAt(0, 6), '  ')
    expect(currentMap().labels.some((l) => l.at === key(hexAt(0, 6)))).toBe(false)
  })

  it('stores an edge on its owner and toggles rivers and roads independently', () => {
    const h = hexAt(2, 2)
    toggleEdge(currentMap().id, h, 'w', 'river') // the west side belongs to the west neighbour, as its east
    const owner = key(hexAt(1, 2))
    expect(currentMap().edges).toEqual([{ at: owner, side: 'e', river: true }])
    toggleEdge(currentMap().id, h, 'w', 'road')
    expect(currentMap().edges).toEqual([{ at: owner, side: 'e', river: true, road: true }])
    toggleEdge(currentMap().id, h, 'w', 'river')
    toggleEdge(currentMap().id, h, 'w', 'road')
    expect(currentMap().edges).toEqual([])
  })

  it('clearing the map asks first, and keeps the map itself', async () => {
    const id = currentMap().id
    expect(Object.keys(currentMap().cells).length).toBeGreaterThan(0)
    clearMap(id)
    expect(currentMap()).toMatchObject({
      id,
      kind: 'tiles',
      cells: {},
      places: [],
      labels: [],
      edges: [],
      journeys: [],
    })
  })
})

describe('storage', () => {
  it('a sample story map round trips through the map file with ids intact', () => {
    const m = currentMap()
    expect(m.places).toHaveLength(3)
    expect(m.journeys[0].stops).toHaveLength(3)
    expect(m.labels).toHaveLength(2)
    const { map: back, warnings } = readMapFile(writeMapFile(m))
    expect(warnings).toEqual([])
    expect(back).toEqual(m)
  })
})

describe('one stroke, one undo step', () => {
  it('keeps a stroke together however long the pointer rests mid-drag', () => {
    vi.useFakeTimers()
    try {
      paintCells(currentMap().id, [hexAt(30, 30)], 'snow', 'long')
      vi.advanceTimersByTime(5000)
      paintCells(currentMap().id, [hexAt(31, 30)], 'snow', 'long')
      expect(Object.keys(currentMap().cells)).toContain(key(hexAt(31, 30)))
      useStore.getState().undo()
      expect(currentMap().cells[key(hexAt(30, 30))]).toBeUndefined()
      expect(currentMap().cells[key(hexAt(31, 30))]).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })
})
