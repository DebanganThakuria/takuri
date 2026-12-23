import { describe, expect, it } from 'vitest'
import { cellKey } from '../../atlas/hex'
import { newTileMap } from '../../atlas/tileMap'
import type { TileMap } from '../../types'
import { readMapFile, writeMapFile } from './mapFile'

/** A 6 x 4 map with terrain, features, two places, a label, a river and a journey with a repeated stop. */
function sample(): TileMap {
  const m = newTileMap('Varrow')
  m.id = 'map_varrow'
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 6; col++) m.cells[cellKey(col, row)] = { terrain: (col + row) % 2 ? 'ice' : 'snow' }
  m.cells[cellKey(2, 1)].feature = 'snowy-pine-1'
  m.cells[cellKey(3, 1)].feature = 'snow-mountain-1'
  m.cells[cellKey(4, 2)].feature = 'tundra-house'
  m.places = [
    { at: cellKey(4, 2), locationId: 'loc_emberfall' },
    { at: cellKey(1, 3), locationId: 'loc_saltmere' },
  ]
  m.labels = [{ id: 'lbl_isle', at: cellKey(2, 0), text: 'Isle of Gloam' }]
  m.edges = [{ at: cellKey(3, 1), side: 'ne', river: true }]
  m.journeys = [
    {
      id: 'jrn_sefa',
      entityId: 'cha_sefa',
      color: '#D9616B',
      stops: ['loc_emberfall', 'loc_saltmere', 'loc_emberfall'],
    },
  ]
  return m
}

/** The lines of one grid section of a written file. */
function grid(text: string, title: string): string[] {
  const lines = text.split('\n')
  const start = lines.indexOf(`## ${title}`) + 2
  const out: string[] = []
  for (let i = start; i < lines.length && lines[i] !== ''; i++) out.push(lines[i])
  return out
}

describe('map file', () => {
  it('round trips a map', () => {
    const m = sample()
    const { map, warnings } = readMapFile(writeMapFile(m))
    expect(warnings).toEqual([])
    expect(map).toEqual(m)
  })

  it('writes the front matter as the spec shows, in column and row', () => {
    const text = writeMapFile(sample())
    expect(text).toContain('origin: [0, 0]')
    expect(text).toContain('  - at: [4, 2]\n    location: loc_emberfall')
    expect(text).toContain('  - at: [3, 1]\n    side: ne\n    river: true')
    expect(text).toContain('  - id: jrn_sefa\n    character: cha_sefa')
    expect(text).toContain('  - id: lbl_isle\n    at: [2, 0]')
    expect(text).toContain('stops: [loc_emberfall, loc_saltmere, loc_emberfall]')
    expect(text).not.toContain('entityId')
  })

  it('generates ids only for labels and journeys a hand-written file leaves without one', () => {
    const text = writeMapFile(sample())
      .replace('  - id: lbl_isle\n    at', '  - at')
      .replace('  - id: jrn_sefa\n    character', '  - character')
    const { map } = readMapFile(text)
    expect(map.labels.map((l) => l.id)).toEqual(['lbl_1'])
    expect(map.journeys.map((j) => j.id)).toEqual(['jrn_1'])
  })

  it('lists only the codes used, sorted', () => {
    const m = newTileMap('Legend')
    m.cells[cellKey(0, 0)] = { terrain: 'snow', feature: 'campfire' }
    m.cells[cellKey(1, 0)] = { terrain: 'ice' }
    const legend = writeMapFile(m).split('legend:\n')[1].split('\n---')[0]
    expect(legend).toBe('  cf: campfire\n  ic: ice\n  sn: snow')
  })

  it('writes negative origins and indents odd rows by absolute row parity', () => {
    const m = newTileMap('Negative')
    for (let row = -2; row <= -1; row++)
      for (let col = -3; col <= -1; col++) m.cells[cellKey(col, row)] = { terrain: 'snow' }
    const text = writeMapFile(m)
    expect(text).toContain('origin: [-3, -2]')
    expect(grid(text, 'Terrain')).toEqual(['sn sn sn', ' sn sn sn'])
    expect(readMapFile(text).map.cells).toEqual(m.cells)
  })

  it('keeps an unknown code in its grid position, byte for byte', () => {
    const lines = writeMapFile(sample()).split('\n')
    const row = lines.findIndex((l, i) => i > lines.indexOf('## Terrain') && l.startsWith('sn'))
    lines[row] = lines[row].replace('sn', 'zz')
    const text = lines.join('\n')
    const { map, warnings } = readMapFile(text)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('zz')
    expect(map.unknown).toEqual({ [cellKey(0, 0)]: { terrain: 'zz' } })
    expect(map.cells[cellKey(0, 0)]).toBeUndefined()
    expect(writeMapFile(map)).toBe(text)
  })

  it('treats a code missing from the legend as unknown, even if the catalogue knows it', () => {
    const text = writeMapFile(sample()).replace('  sn: snow\n', '')
    const { map, warnings } = readMapFile(text)
    expect(warnings.some((w) => w.includes('sn'))).toBe(true)
    expect(Object.keys(map.unknown ?? {}).length).toBeGreaterThan(0)
    expect(writeMapFile(map)).toBe(text)
  })

  it('survives ragged rows, tabs and a missing indent, warning with the line number', () => {
    const text = [
      '---',
      'id: map_x',
      'name: X',
      'tileset: paperhex',
      'origin: [0, 0]',
      'legend:',
      '  sn: snow',
      '---',
      '',
      '## Terrain',
      '',
      'sn sn sn',
      'sn sn',
      'sn\tsn sn',
      '',
    ].join('\n')
    const { map, warnings } = readMapFile(text)
    expect(Object.keys(map.cells)).toHaveLength(8)
    expect(warnings.filter((w) => w.includes('line 13')).length).toBeGreaterThanOrEqual(2)
    expect(warnings.some((w) => w.includes('line 14') && /tab/i.test(w))).toBe(true)
  })

  it('writes an empty map with no grid and reads it back empty', () => {
    const text = writeMapFile(newTileMap('Blank'))
    expect(text).not.toContain('## ')
    const { map, warnings } = readMapFile(text)
    expect(warnings).toEqual([])
    expect(map.cells).toEqual({})
    expect(map.name).toBe('Blank')
  })

  it('gives a tile the catalogue lacks a code that clashes with nothing', () => {
    const m = newTileMap('Odd')
    m.cells[cellKey(0, 0)] = { terrain: 'snow', feature: 'mystery-rock' }
    m.cells[cellKey(1, 0)] = { terrain: 'mystery-reef' }
    const text = writeMapFile(m)
    const legend = text.split('legend:\n')[1].split('\n---')[0].split('\n')
    const codes = legend.map((l) => l.trim().split(':')[0])
    expect(new Set(codes).size).toBe(3)
    for (const c of codes) expect(c).toHaveLength(2)
    expect(readMapFile(text).map.cells).toEqual(m.cells)
  })

  it('drops malformed list items with a warning naming the list and index, and never throws', () => {
    const text = [
      '---',
      'id: map_x',
      'tileset: paperhex',
      'places:',
      '  -',
      '  - 5',
      '  - [1, 2]',
      '  - at: [1, 1]',
      '    location: loc_a',
      'labels: [5, null]',
      'edges: ["x"]',
      'journeys: [null, {id: j1, character: c, stops: [a]}]',
      '---',
      '',
    ].join('\n')
    const { map, warnings } = readMapFile(text)
    expect(map.places).toHaveLength(1)
    expect(map.labels).toEqual([])
    expect(map.edges).toEqual([])
    expect(map.journeys.map((j) => j.id)).toEqual(['j1'])
    expect(warnings.some((w) => w.includes('places') && w.includes('0'))).toBe(true)
    expect(warnings.some((w) => w.includes('labels') && w.includes('1'))).toBe(true)
    expect(warnings.some((w) => w.includes('edges'))).toBe(true)
    expect(warnings.some((w) => w.includes('journeys') && w.includes('0'))).toBe(true)
  })

  it.each(['.inf', '1e16', '0.5', '-.inf', '1e400'])('replaces an unsafe origin (%s) with 0 and warns', (bad) => {
    const text = `---\nid: m\ntileset: paperhex\norigin: [${bad}, 2]\nlegend:\n  sn: snow\n---\n\n## Terrain\n\nsn sn\n`
    const { map, warnings } = readMapFile(text)
    expect(warnings.some((w) => w.includes('origin'))).toBe(true)
    expect(Object.keys(map.cells)).toEqual([cellKey(0, 2), cellKey(1, 2)])
    expect(writeMapFile(map)).toContain('origin: [0, 2]')
  })

  it('ignores coordinates outside the safe range', () => {
    const text =
      '---\nid: m\ntileset: paperhex\nplaces:\n  - at: [1e16, 0]\n    location: a\n  - at: [200000, 0]\n    location: b\n---\n'
    const { map, warnings } = readMapFile(text)
    expect(map.places).toEqual([])
    expect(warnings).toHaveLength(2)
  })

  it('finishes writing a map with cells absurdly far apart', () => {
    const m = newTileMap('Far')
    m.cells[cellKey(0, 0)] = { terrain: 'snow' }
    m.cells[cellKey(5_000_000, 0)] = { terrain: 'snow' }
    const t0 = Date.now()
    const text = writeMapFile(m)
    expect(Date.now() - t0).toBeLessThan(5000)
    expect(text.length).toBeLessThan(20_000_000)
  })

  // Writes and reads a very large grid, which takes over five seconds on a slow machine.
  it('keeps every cell of a map wider than the grid window, as a list in the front matter', () => {
    const m = newTileMap('Wide')
    m.cells[cellKey(0, 0)] = { terrain: 'snow', feature: 'campfire' }
    m.cells[cellKey(5000, 0)] = { terrain: 'ice' }
    m.cells[cellKey(5000, 3000)] = { feature: 'campfire' }
    m.cells[cellKey(-5000, -4)] = { terrain: 'snow' }
    const text = writeMapFile(m)
    expect(text).toContain('overflow:')
    const { map, warnings } = readMapFile(text)
    expect(warnings).toEqual([])
    expect(map.cells).toEqual(m.cells)
    expect(writeMapFile(map)).toBe(text)
  }, 30_000)

  it('keeps an unknown code on a far cell, byte for byte', () => {
    const m = newTileMap('Far unknown')
    m.cells[cellKey(0, 0)] = { terrain: 'snow' }
    m.cells[cellKey(4000, 0)] = { terrain: 'snow' }
    const text = writeMapFile(m).replace('terrain: sn\n', 'terrain: zz\n')
    const { map } = readMapFile(text)
    expect(map.unknown).toEqual({ [cellKey(4000, 0)]: { terrain: 'zz' } })
    expect(writeMapFile(map)).toBe(text)
  })

  it('ignores an overflow item without a position, with a warning', () => {
    const text =
      '---\nid: m\ntileset: paperhex\nlegend:\n  sn: snow\noverflow:\n  - {terrain: sn}\n  - {at: [9, 9], terrain: sn}\n---\n'
    const { map, warnings } = readMapFile(text)
    expect(Object.keys(map.cells)).toEqual([cellKey(9, 9)])
    expect(warnings).toHaveLength(1)
  })

  it.each(['__proto__', 'constructor', 'prototype'])('treats %s in a file as an ordinary key', (name) => {
    const text = [
      '---',
      'id: m',
      'tileset: paperhex',
      'legend:',
      '  sn: snow',
      `  ${name}: polluted`,
      `${name}:`,
      '  polluted: true',
      'places:',
      '  - at: [0, 0]',
      '    location: a',
      `    ${name}:`,
      '      polluted: true',
      'overflow:',
      `  - {at: [0, 0], terrain: sn, ${name}: x}`,
      '---',
      '',
    ].join('\n')
    const { map } = readMapFile(text)
    const out = writeMapFile(map)
    readMapFile(out)
    for (const polluted of [{}, map.cells, map.rest, map.places[0], map.places[0].rest, map.unknown ?? {}])
      expect((polluted as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.hasOwn(map.rest ?? {}, name)).toBe(true)
    expect(Object.hasOwn(map.places[0].rest ?? {}, name)).toBe(true)
    expect(out).toContain(`${name}:`)
    expect(map.cells[cellKey(0, 0)]).toEqual({ terrain: 'snow' })
  })

  it('keeps an unknown code apart from a catalogue code painted later', () => {
    const text = writeMapFile(sample()).replace('  sn: snow\n', '')
    const { map } = readMapFile(text)
    const unknownCells = Object.keys(map.unknown ?? {})
    expect(unknownCells.length).toBeGreaterThan(0)
    map.cells[cellKey(10, 10)] = { terrain: 'snow' }
    const back = readMapFile(writeMapFile(map)).map
    expect(Object.keys(back.unknown ?? {}).toSorted()).toEqual(unknownCells.toSorted())
    expect(back.cells[cellKey(10, 10)]).toEqual({ terrain: 'snow' })
    for (const k of unknownCells) expect(back.cells[k]?.terrain).not.toBe('snow')
  })

  it('writes back front matter keys, item fields, preface text and sections it does not understand', () => {
    const text = [
      '---',
      'id: map_varrow',
      'name: Varrow',
      'tileset: paperhex',
      'origin: [0, 0]',
      'parent: map_varrow_world',
      'at: [4, 2]',
      'legend:',
      '  sn: snow',
      'places:',
      '  - at: [1, 0]',
      '    location: loc_a',
      '    note: the old fort',
      '---',
      '',
      'A map of the northern passes.',
      '',
      '## Terrain',
      '',
      'sn sn',
      '',
      '## Notes',
      '',
      'Snow falls here all year.',
      '',
    ].join('\n')
    const { map } = readMapFile(text)
    const out = writeMapFile(map)
    expect(out).toContain('parent: map_varrow_world')
    expect(out).toContain('at: [4, 2]')
    expect(out).toContain('note: the old fort')
    expect(out).toContain('A map of the northern passes.')
    expect(out).toContain('## Notes\n\nSnow falls here all year.')
    const again = readMapFile(out).map
    expect(again.rest).toEqual({ parent: 'map_varrow_world', at: [4, 2] })
    expect(again.extraSections?.map((s) => s.heading)).toEqual(['', 'Notes'])
    expect(writeMapFile(again)).toBe(out)
  })

  it('drops duplicate places, labels and journeys with a warning', () => {
    const text =
      '---\nid: m\ntileset: paperhex\nplaces:\n  - {at: [1, 1], location: a}\n  - {at: [2, 2], location: a}\n  - {at: [1, 1], location: b}\nlabels:\n  - {id: l, at: [0, 0], text: x}\n  - {id: l, at: [1, 0], text: y}\n---\n'
    const { map, warnings } = readMapFile(text)
    expect(map.places).toHaveLength(1)
    expect(map.labels).toHaveLength(1)
    expect(warnings).toHaveLength(3)
  })

  it('accepts only #rrggbb journey colours and caps label text', () => {
    const text = `---\nid: m\ntileset: paperhex\nlabels:\n  - {id: l, at: [0, 0], text: ${'x'.repeat(500)}}\njourneys:\n  - {id: j, character: c, color: "url(https://evil)", stops: []}\n---\n`
    const { map } = readMapFile(text)
    expect(map.labels[0].text).toHaveLength(200)
    expect(map.journeys[0].color).toBe('#E8875B')
  })
})
