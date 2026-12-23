import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { EditorHandle } from '../../components/editor/Editor'
import { place } from '../../lib/suggestions'
import type { Chapter } from '../../lib/types'
import { SuggestionItem } from './SuggestionItem'
import type { OpenCard, Reviewing } from './useReview'

const WIDTH = 340
const GAP = 8
/** The most of the window's height the card takes. */
const TALLEST = 0.6
/** Beside a passage, a card cut down to less than this is no use; it covers the passage instead. */
const SHORTEST = 200

/**
 * Where a card of this height goes: below the passage, else above it, else cut down to the larger space. Only
 * when neither side has room does it cover the passage, from the foot of the window.
 */
function beside(passage: DOMRect, height: number) {
  const below = window.innerHeight - passage.bottom - 2 * GAP
  const above = passage.top - 2 * GAP
  if (height <= below) return { top: passage.bottom + GAP, height }
  if (height <= above) return { top: passage.top - GAP - height, height }
  const room = Math.max(above, below)
  if (room >= SHORTEST) return { top: below >= above ? passage.bottom + GAP : GAP, height: room }
  return { top: window.innerHeight - GAP - height, height }
}

/** Keys that open or walk the cards, and modifiers on their own, leave the card open. */
const KEEPS_OPEN = new Set(['F8', 'Shift', 'Control', 'Alt', 'Meta'])

/**
 * The small card beside a marked passage. It closes on Escape, on a press elsewhere and when the writer goes on
 * typing, and follows the passage when the page scrolls.
 */
export function SuggestionCard({
  chapter,
  card: { id, focus },
  review,
  editor,
}: {
  chapter: Chapter
  card: OpenCard
  review: Reviewing
  editor: RefObject<EditorHandle | null>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number; maxHeight: number } | null>(null)
  const suggestion = chapter.suggestions.find((s) => s.id === id)
  const placed = suggestion && place(chapter, suggestion)
  const { close } = review

  // After every render: the passage moves as the text around it changes.
  useLayoutEffect(() => {
    const follow = () => {
      const mark = editor.current?.rectOf(id)
      const own = ref.current
      const body = own?.querySelector('.sugg-body')
      if (!mark || !own || !body) return
      // Its height with nothing scrolled out of sight. Not getBoundingClientRect, which the entry animation scales.
      const whole = own.offsetHeight + body.scrollHeight - body.clientHeight
      const { top, height } = beside(mark, Math.min(whole, window.innerHeight * TALLEST))
      const left = Math.max(GAP, Math.min(mark.left, window.innerWidth - own.offsetWidth - GAP))
      const next = { left, top: Math.round(top), maxHeight: Math.round(height) }
      // Rounded measurements can differ by a pixel between renders, which must not set off another.
      const still = (was: typeof next) =>
        Math.abs(was.left - next.left) < 2 &&
        Math.abs(was.top - next.top) < 2 &&
        Math.abs(was.maxHeight - next.maxHeight) < 2
      setAt((was) => (was && still(was) ? was : next))
    }
    follow()
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  })

  // Keyboard users land on the first button once the card is in place.
  const shown = at !== null
  useEffect(() => {
    if (focus && shown) ref.current?.querySelector('button')?.focus()
  }, [focus, shown])

  useEffect(() => {
    // The press or key that opened the card reaches the window after it has mounted, and must not close it.
    const opened = performance.now()
    const outside = (e: Event) => e.timeStamp > opened && !ref.current?.contains(e.target as Node)
    const onPress = (e: Event) => outside(e) && close()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        editor.current?.focus()
      } else if (outside(e) && !KEEPS_OPEN.has(e.key)) close()
    }
    window.addEventListener('pointerdown', onPress)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPress)
      window.removeEventListener('keydown', onKey)
    }
  }, [close, editor])

  if (!placed) return null
  return createPortal(
    <div
      ref={ref}
      className="sugg-card"
      role="dialog"
      aria-label="Suggestion"
      style={{ width: `min(${WIDTH}px, calc(100vw - ${2 * GAP}px))`, ...(at ?? { visibility: 'hidden' }) }}
      onKeyDown={(e) => e.key === 'F8' && editor.current?.step(e.shiftKey ? -1 : 1)}
      onClick={(e) => (e.target as HTMLElement).closest('button') && editor.current?.focus()}
    >
      <SuggestionItem placed={placed} review={review} scrolls />
    </div>,
    document.body,
  )
}
