import { useState } from 'react'
import { Modal } from '../../components/ui'
import type { Suggestion } from '../../lib/types'
import { compareWords } from '../../lib/wordDiff'
import type { Reviewing } from './useReview'

/** A rewrite beside the passage as written, to be edited before it is accepted. */
export function CompareRewrite({ suggestion, review }: { suggestion: Suggestion; review: Reviewing }) {
  const [text, setText] = useState(suggestion.text)
  const done = () => review.compare(null)
  // What the suggestion takes out or changes, so the eye can go straight to it. A true rewrite is left unmarked.
  const compared = compareWords(suggestion.quote, suggestion.text)
  return (
    <Modal
      title="Compare the rewrite"
      width={980}
      onClose={done}
      footer={
        <>
          <button
            className="btn btn-ghost"
            onClick={() => {
              done()
              review.reject([suggestion.id])
            }}
          >
            Reject
          </button>
          <span className="spacer" />
          <button className="btn btn-ghost" onClick={done}>
            Close
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              done()
              review.accept([suggestion.id], { replacement: text })
            }}
          >
            Accept
          </button>
        </>
      }
    >
      {suggestion.reason && <p className="muted small sugg-why">{suggestion.reason}</p>}
      <div className="compare">
        <section>
          <h3 className="section-title">As written</h3>
          <div className="compare-text" tabIndex={0} role="region" aria-label="As written">
            {compared
              ? compared
                  .filter((part) => part.kind !== 'ins')
                  .map((part, i) => (part.kind === 'del' ? <mark key={i}>{part.text}</mark> : part.text))
              : suggestion.quote}
          </div>
        </section>
        <section>
          <h3 className="section-title">Suggested</h3>
          <textarea
            className="textarea compare-text"
            aria-label="Suggested text, yours to edit"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </section>
      </div>
    </Modal>
  )
}
