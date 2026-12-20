// The sample story's map: a small painted patch of Varrow, from the snowy north down to the sea.

import { uid } from '../util'
import type { TileMap } from '../types'
import { cellKey } from './hex'
import { tileByCode } from './tiles'
import { newTileMap } from './tileMap'

const TERRAIN = [
  'ic sn sn sn sh sh sn ic',
  'sn sn sh sh sh sn sn sn',
  'tu tu tu gh gh tu sn sn',
  'gr gr gr gr gh gr tu ~~',
  'gr gr gr gr gr gr ~~ ~~',
  '~~ gr gr dt gr ~~ ~~ ~~',
  '~~ ~~ sa sa ~~ ~~ sr ~~',
]
const FEATURES = [
  '.. .. .. .. .. .. .. is',
  '.. .. sm sm sm .. sp ..',
  'sp sp .. .. .. .. sp ..',
  'pi .. .. to .. .. .. ..',
  '.. pi .. .. .. lk .. ..',
  '.. cf .. .. .. .. .. ..',
  '.. .. .. .. .. .. .. ..',
]

/** Varrow as a tile map: three marked places, one journey for the hero, two labels. */
export function varrowMap(places: { emberfall: string; saltmere: string; gloam: string }, heroId: string): TileMap {
  const m = newTileMap('Varrow')
  for (const [layer, rows] of [
    ['terrain', TERRAIN],
    ['feature', FEATURES],
  ] as const)
    for (const [row, line] of rows.entries())
      for (const [col, code] of line.split(' ').entries()) {
        const tile = tileByCode(code)
        if (tile) (m.cells[cellKey(col, row)] ??= {})[layer] = tile.id
      }
  m.places = [
    { at: cellKey(3, 3), locationId: places.emberfall },
    { at: cellKey(1, 5), locationId: places.saltmere },
    { at: cellKey(7, 0), locationId: places.gloam },
  ]
  m.journeys = [
    {
      id: uid('jrn'),
      entityId: heroId,
      color: '#D9616B',
      stops: [places.emberfall, places.saltmere, places.gloam],
    },
  ]
  m.labels = [
    { id: uid('lbl'), at: cellKey(3, 1), text: 'Ninefold Pass' },
    { id: uid('lbl'), at: cellKey(5, 4), text: 'Lake Hush' },
  ]
  return m
}
