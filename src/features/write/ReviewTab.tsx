import { useMemo } from 'react'
import { placed } from '../../lib/suggestions'
import { SuggestionItem } from './SuggestionItem'
import { useLaggingChapter } from './useLaggingChapter'
import type { Reviewing } from './useReview'

/** How many of a chapter's suggestions can still be acted on, or nothing: the Review tab's badge. */
export function ReviewCount({ id }: { id: string }) {
  const c = useLaggingChapter(id)
  const open = useMemo(() => (c ? placed(c).filter((p) => !p.outdated).length : 0), [c])
  return open ? (
    <span className="badge">
      {open} <span className="sr-only">open</span>
    </span>
  ) : null
}

/** Every suggestion and note on the chapter in text order, the outdated last. */
export function ReviewTab({ id, review, onShow }: { id: string; review: Reviewing; onShow: (id: string) => void }) {
  const c = useLaggingChapter(id)
  const all = useMemo(() => (c ? placed(c) : []), [c])
  if (!all.length)
    return (
      <p className="muted small">
        Nothing to review. When an assistant suggests changes to this chapter or leaves notes, they wait here until you
        accept or reject them.
      </p>
    )
  const fixes = all.filter((p) => p.suggestion.kind === 'fix' && !p.outdated).map((p) => p.suggestion.id)
  return (
    <>
      <div className="review-all">
        {fixes.length > 0 && (
          <button
            className="btn btn-sm"
            onClick={() => review.accept(fixes, { snapshot: 'Before accepting all fixes' })}
          >
            Accept all fixes ({fixes.length})
          </button>
        )}
        <button className="btn btn-sm btn-ghost" onClick={() => review.reject(all.map((p) => p.suggestion.id))}>
          Reject all
        </button>
      </div>
      {all.map((p) => (
        <SuggestionItem key={p.suggestion.id} placed={p} review={review} onShow={() => onShow(p.suggestion.id)} />
      ))}
    </>
  )
}
