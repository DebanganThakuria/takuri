// Screen geometry for the tile canvas: one hex size shared by hit testing, outlines and tile art.

import { fromKey, hexToPixel, range, type Hex, type Side } from '../../../lib/atlas/hex'
import { TILE } from '../../../lib/atlas/tiles'
import type { TileMap } from '../../../lib/types'

/** Hex circumradius in world units: the art's hex is 206 px wide, so neighbouring outlines meet exactly. */
export const HEX_SIZE = TILE.hexWidth / Math.sqrt(3)

/** Hexes per chunk side; chunks redraw independently of each other. */
export const CHUNK = 16

/** Hexes around the origin shown on a map with nothing painted yet. */
export const BLANK_MAP_RADIUS = 3

/** How far the view may zoom out: low enough to see a continent of a few thousand hexes at once. */
export const MIN_ZOOM = 0.05
/** How far fitting the map may zoom in. */
export const MAX_FIT_ZOOM = 1.2

/** A position in world units. */
export interface Point {
  x: number
  y: number
}

/** A rectangle in world units. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Top-left corner of the tile image that puts its hex on top of hex `h`. */
export function tileOrigin(h: Hex): Point {
  const c = hexToPixel(h, HEX_SIZE)
  return { x: c.x - TILE.offsetX - TILE.hexWidth / 2, y: c.y - TILE.offsetY - TILE.hexHeight / 2 }
}

/** The six corners of a hex, starting bottom right and turning clockwise on screen. */
export function corners(h: Hex): Point[] {
  const c = hexToPixel(h, HEX_SIZE)
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (30 + 60 * i)
    return { x: c.x + HEX_SIZE * Math.cos(a), y: c.y + HEX_SIZE * Math.sin(a) }
  })
}

/** A point as text for an SVG attribute, rounded to a tenth of a unit: "x y", or with another separator. */
export const coords = (p: Point, separator = ' ') => `${p.x.toFixed(1)}${separator}${p.y.toFixed(1)}`

/** SVG polygon points for one hex. */
export function hexPoints(h: Hex): string {
  return corners(h)
    .map((p) => coords(p, ','))
    .join(' ')
}

const SIDE_CORNERS: Record<Side, [number, number]> = {
  e: [5, 0],
  ne: [4, 5],
  nw: [3, 4],
  w: [2, 3],
  sw: [1, 2],
  se: [0, 1],
}

/** The two end points of one side of a hex. */
export function sideEnds(h: Hex, side: Side): [Point, Point] {
  const c = corners(h)
  const [a, b] = SIDE_CORNERS[side]
  return [c[a], c[b]]
}

/** World-unit box around the painted hexes, or around a small patch when the map is empty. */
export function contentBox(m: TileMap): Box {
  const keys = [...Object.keys(m.cells), ...Object.keys(m.unknown ?? {})]
  const hexes = keys.length ? keys.map(fromKey) : range({ q: 0, r: 0 }, BLANK_MAP_RADIUS)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const h of hexes) {
    const c = hexToPixel(h, HEX_SIZE)
    x0 = Math.min(x0, c.x - TILE.hexWidth / 2)
    x1 = Math.max(x1, c.x + TILE.hexWidth / 2)
    y0 = Math.min(y0, c.y - TILE.hexHeight / 2)
    y1 = Math.max(y1, c.y + TILE.hexHeight / 2)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Pan and zoom that centre a box in a viewport with some padding, never zoomed in past `MAX_FIT_ZOOM`. */
export function fitTransform(box: Box, width: number, height: number, pad = 48): Point & { k: number } {
  const k = Math.min(MAX_FIT_ZOOM, Math.max(MIN_ZOOM, Math.min((width - pad * 2) / box.w, (height - pad * 2) / box.h)))
  return { k, x: width / 2 - (box.x + box.w / 2) * k, y: height / 2 - (box.y + box.h / 2) * k }
}
