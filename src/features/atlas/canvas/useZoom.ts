// Pan and zoom for the canvas: d3-zoom on the svg, the view remembered per map.

import { select } from 'd3-selection'
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom'
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useLatest } from '../../../lib/hooks'
import { isTextTarget } from '../../../lib/util'
import { readLocalJson } from '../../../lib/localJson'
import type { Box } from './geometry'
import { MIN_ZOOM, fitTransform } from './geometry'

interface View {
  x: number
  y: number
  k: number
}

/** How far the view may zoom in. */
const MAX_ZOOM = 4
/** How long the view must rest before it is remembered. */
const SAVE_VIEW_DELAY_MS = 250

const viewKey = (mapId: string) => `takuri:mapview:${mapId}`

function savedView(mapId: string): View | null {
  const v = readLocalJson(viewKey(mapId)) as View | null
  return v && [v.x, v.y, v.k].every(Number.isFinite) && v.k > 0 ? v : null
}

interface Options {
  svg: RefObject<SVGSVGElement | null>
  world: RefObject<SVGGElement | null>
  mapId: string
  /** Whether a brush is selected: a plain drag then paints instead of panning. */
  brush: boolean
  content: Box
}

/** Attaches d3-zoom to the svg and returns `fit`, `zoomBy` and the ref that is true while Space is held. */
export function useZoom({ svg, world, mapId, brush, content }: Options) {
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const panKey = useRef(false)
  const brushRef = useLatest(brush)
  const contentRef = useLatest(content)

  const fit = useCallback(() => {
    const el = svg.current
    if (!el || !behavior.current || !el.clientWidth) return
    const t = fitTransform(contentRef.current, el.clientWidth, el.clientHeight)
    select(el).call(behavior.current.transform, zoomIdentity.translate(t.x, t.y).scale(t.k))
  }, [svg, contentRef])

  const zoomBy = useCallback(
    (factor: number) => {
      if (svg.current && behavior.current) select(svg.current).call(behavior.current.scaleBy, factor)
    },
    [svg],
  )

  useEffect(() => {
    const el = svg.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let last: View | null = null
    let touched = false
    const notes = el.querySelectorAll<SVGGElement>('.map-places, .map-labels')
    const save = () => last && localStorage.setItem(viewKey(mapId), JSON.stringify(last))
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([MIN_ZOOM, MAX_ZOOM])
      .filter((e: Event) => {
        if (e.type === 'wheel') return true
        if (e instanceof TouchEvent) return !brushRef.current || e.touches.length > 1
        const b = (e as MouseEvent).button
        return b === 1 || (b === 0 && (!brushRef.current || panKey.current))
      })
      .on('zoom', (e) => {
        const { x, y, k } = e.transform
        world.current?.setAttribute('transform', `translate(${x} ${y}) scale(${k})`)
        // Only the chips and labels read --k; setting it on the svg would restyle every tile.
        for (const g of notes) g.style.setProperty('--k', String(k))
        last = { x, y, k }
        if (e.sourceEvent) touched = true
        clearTimeout(timer)
        timer = setTimeout(save, SAVE_VIEW_DELAY_MS)
      })
    behavior.current = z
    const sel = select(el).call(z).on('dblclick.zoom', null)

    // The saved view, or the whole map in frame (kept framed while the layout settles, until the first drag or wheel).
    let started = false
    const saved = savedView(mapId)
    const ro = new ResizeObserver(() => {
      if (!el.clientWidth || (started && (saved || touched))) return
      started = true
      if (saved) sel.call(z.transform, zoomIdentity.translate(saved.x, saved.y).scale(saved.k))
      else fit()
    })
    ro.observe(el)

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTextTarget(e.target)) {
        panKey.current = e.type === 'keydown'
        el.classList.toggle('panning', panKey.current)
        if (e.type === 'keydown' && e.target === document.body) e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      ro.disconnect()
      clearTimeout(timer)
      save()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      sel.on('.zoom', null)
      behavior.current = null
    }
  }, [svg, world, mapId, brushRef, fit])

  return { fit, zoomBy, panKey }
}
