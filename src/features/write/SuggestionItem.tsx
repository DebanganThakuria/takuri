import { useMemo } from 'react'
import { Check, Columns2, X } from 'lucide-react'
import { SUGGESTION_LABELS, type Placed } from '../../lib/suggestions'
import type { Suggestion } from '../../lib/types'
import { abridge, compareWords, type Part } from '../../lib/wordDiff'
import type { Reviewing } from './useReview'

/** What a screen reader is told a lone space or mark is, as it would pass over them in silence. */
const SPOKEN: Record<string, string> = {
  ' ': 'space',
  '\n': 'line break',
  '\n\n': 'paragraph break',
  ',': 'comma',
  '.': 'full stop',
  ';': 'semicolon',
  ':': 'colon',
  '!': 'exclamation mark',
  '?': 'question mark',
  '-': 'hyphen',
}

/** A stretch taken out or put in. Space is drawn as dots and paragraph marks, so that it can be seen. */
function Changed({ part: { kind, text } }: { part: Part }) {
  const Tag = kind === 'del' ? 'del' : 'ins'
  const said = SPOKEN[text] ?? (text.trim() ? '' : 'space')
  const seen = text.trim() ? text : text.replaceAll(' ', '·').replaceAll('\n', '¶\n')
  return (
    <Tag className={said ? 'lone' : undefined}>
      <span className="sr-only">{kind === 'del' ? 'removed' : 'added'} </span>
      {said ? (
        <>
          <span aria-hidden="true">{seen}</span>
          <span className="sr-only">{said}</span>
        </>
      ) : (
        seen
      )}
    </Tag>
  )
}

/** What would change, or what the note is about. */
function Proposal({ suggestion: { kind, quote, text } }: { suggestion: Suggestion }) {
  const compared = useMemo(() => (kind === 'note' ? null : compareWords(quote, text)), [kind, quote, text])
  if (kind === 'note')
    return (
      <>
        {quote && <blockquote className="sugg-quote">{quote}</blockquote>}
        <p className="sugg-text">{text}</p>
      </>
    )
  const whole: Part[] = [
    { kind: 'del', text: quote },
    { kind: 'ins', text },
  ]
  return (
    <p className={`sugg-change${!compared && kind === 'rewrite' ? ' rewritten' : ''}`}>
      {(compared ? abridge(compared) : whole.filter((part) => part.text)).map((part, i) =>
        part.kind === 'same' ? part.text : <Changed key={i} part={part} />,
      )}
      {!text && <span className="faint"> (cut)</span>}
    </p>
  )
}

/** One suggestion with what can be done about it, as the card, the Review tab and the Details tab show it. */
export function SuggestionItem({
  placed: { suggestion, range, outdated },
  review,
  onShow,
  scrolls,
}: {
  placed: Placed
  review: Reviewing
  /** Shows the passage in the text. */
  onShow?: () => void
  /** The change and its reason scroll on their own, so that a long one never pushes the buttons away. */
  scrolls?: boolean
}) {
  const { id, kind, reason, quote, text } = suggestion
  const label = SUGGESTION_LABELS[kind]
  const about = `${label.toLowerCase()}: ${(kind === 'note' ? text : quote || text).slice(0, 40)}`
  return (
    <article className={`sugg ${kind}${outdated ? ' outdated' : ''}`} aria-label={`${label} suggestion`}>
      <header className="sugg-head">
        <span className="sugg-kind">{label}</span>
        {outdated && <span className="sugg-old">Out of date: the text has changed</span>}
        <span className="spacer" />
        {range && onShow && (
          <button className="link-btn small" onClick={onShow} aria-label={`Show in text: ${about}`}>
            Show
          </button>
        )}
      </header>
      <div className="sugg-body" tabIndex={scrolls ? 0 : undefined}>
        <Proposal suggestion={suggestion} />
        {reason && <p className="sugg-reason">{reason}</p>}
      </div>
      <div className="sugg-actions">
        {kind !== 'note' && !outdated && (
          <button className="btn btn-sm btn-primary" onClick={() => review.accept([id])} aria-label={`Accept ${about}`}>
            <Check /> Accept
          </button>
        )}
        {kind === 'rewrite' && !outdated && (
          <button className="btn btn-sm" onClick={() => review.compare(id)} aria-label={`Compare ${about}`}>
            <Columns2 /> Compare
          </button>
        )}
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => review.reject([id])}
          aria-label={`${kind === 'note' ? 'Done with' : 'Reject'} ${about}`}
        >
          {kind === 'note' ? <Check /> : <X />} {kind === 'note' ? 'Done' : 'Reject'}
        </button>
      </div>
    </article>
  )
}
