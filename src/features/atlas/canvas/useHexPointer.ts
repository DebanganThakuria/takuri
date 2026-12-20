// Pointer to hex: converts pointer positions through the zoom transform, paints strokes and reports clicks.

import { useEffect, useState, type RefObject } from 'react'
import { paintCells } from '../../../lib/atlas/actions'
import { hexLine, hexToPixel, key, pixelToHex, type Hex } from '../../../lib/atlas/hex'
import { TILE } from '../../../lib/atlas/tiles'
import { useLatest } from '../../../lib/hooks'
import { uid } from '../../../lib/util'
import { HEX_SIZE } from './geometry'

/** A press that moves less than this many pixels before release is a click, not a drag. */
const CLICK_SLOP_PX = 5

interface Options {
  svg: RefObject<SVGSVGElement | null>
  world: RefObject<SVGGElement | null>
  mapId: string
  brush: string | null
  /** True while Space is held: drags pan instead of painting. */
  panKey: RefObject<boolean>
  onHexClick: (h: Hex, anchor: DOMRect) => void
}

/** Wires painting, hover and click handling onto the canvas svg; returns the hex under the pointer. */
export function useHexPointer({ svg, world, mapId, brush, panKey, onHexClick }: Options): Hex | null {
  const [hover, setHover] = useState<Hex | null>(null)
  const live = useLatest({ mapId, brush, onHexClick })

  useEffect(() => {
    const el = svg.current
    if (!el) return
    const pointers = new Set<number>()
    let stroke: { id: string; last: Hex } | null = null
    let tap: { x: number; y: number; hex: Hex } | null = null

    const hexAt = (e: PointerEvent): Hex | null => {
      const m = world.current?.getScreenCTM()
      if (!m) return null
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
      return pixelToHex(p, HEX_SIZE)
    }
    const rectOf = (h: Hex): DOMRect => {
      const m = world.current!.getScreenCTM()!
      const { x, y } = hexToPixel(h, HEX_SIZE)
      const center = new DOMPoint(x, y).matrixTransform(m)
      const width = TILE.hexWidth * m.a
      const height = TILE.hexHeight * m.a
      return new DOMRect(center.x - width / 2, center.y - height / 2, width, height)
    }
    const painting = (e: PointerEvent) => !!live.current.brush && !panKey.current && e.button === 0

    const down = (e: PointerEvent) => {
      pointers.add(e.pointerId)
      if (pointers.size > 1) {
        stroke = null
        tap = null
        return
      }
      const h = hexAt(e)
      if (!h || e.button > 0) return
      if (painting(e)) {
        stroke = { id: uid('stk'), last: h }
        el.setPointerCapture(e.pointerId)
        paintCells(live.current.mapId, [h], live.current.brush!, stroke.id)
      } else if (!panKey.current) tap = { x: e.clientX, y: e.clientY, hex: h }
    }
    const move = (e: PointerEvent) => {
      const h = hexAt(e)
      setHover((old) => (h && old && key(old) === key(h) ? old : e.pointerType === 'touch' ? null : h))
      if (!stroke || !h || key(h) === key(stroke.last)) return
      // A line of hexes, so a fast drag leaves no holes.
      paintCells(live.current.mapId, hexLine(stroke.last, h).slice(1), live.current.brush!, stroke.id)
      stroke.last = h
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      stroke = null
      if (tap && !live.current.brush && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < CLICK_SLOP_PX)
        live.current.onHexClick(tap.hex, rectOf(tap.hex))
      tap = null
    }
    const cancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      stroke = null
      tap = null
    }
    const leave = () => setHover(null)

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('pointerleave', leave)
    }
  }, [svg, world, panKey, live])

  return hover
}
