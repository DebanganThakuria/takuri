// Empty hex outlines around the painted land, so there is always somewhere to paint next.

import { useMemo } from 'react'
import { fromKey, key, range } from '../../../lib/atlas/hex'
import type { TileMap } from '../../../lib/types'
import { BLANK_MAP_RADIUS, hexPoints } from './geometry'

const path = (keys: Iterable<string>) =>
  [...keys].map((k) => `M${hexPoints(fromKey(k)).replaceAll(' ', 'L')}Z`).join('')

/** Faint outlines for every empty hex within two steps of land (or a small patch on a blank map). */
export function GridLayer({ cells, unknown }: { cells: TileMap['cells']; unknown: TileMap['unknown'] }) {
  const { empty, unknownPath } = useMemo(() => {
    const taken = new Set([...Object.keys(cells), ...Object.keys(unknown ?? {})])
    const near = new Set<string>()
    for (const k of taken) for (const h of range(fromKey(k), 2)) near.add(key(h))
    if (!taken.size) for (const h of range({ q: 0, r: 0 }, BLANK_MAP_RADIUS)) near.add(key(h))
    for (const k of taken) near.delete(k)
    return { empty: path(near), unknownPath: path(Object.keys(unknown ?? {})) }
  }, [cells, unknown])
  return (
    <g className="map-grid">
      <path className="hex-empty" d={empty} />
      {unknownPath && <path className="hex-unknown" d={unknownPath} />}
    </g>
  )
}
