import { memo, useMemo, useState, type CSSProperties, type RefObject } from 'react'
import { Bot, Copy, PanelRight } from 'lucide-react'
import { useStore } from '../../lib/store'
import { patchChapter } from '../../lib/actions'
import type { Chapter, ChapterStatus } from '../../lib/types'
import { relTime } from '../../lib/util'
import { renderMarkdown } from '../../lib/md'
import { AutoTextarea } from '../../components/ui'
import { chapterContext, copyRich, copyText } from '../../lib/ai'
import { stripNotes } from '../../lib/files'
import { STATUS_META } from '../../lib/model'
import { CastCount, CastList } from './CastList'
import { Peek } from './Peek'
import { ReviewCount, ReviewTab } from './ReviewTab'
import { Snapshots } from './Snapshots'
import { SuggestionItem } from './SuggestionItem'
import type { Reviewing } from './useReview'
import type { EditorHandle } from '../../components/editor/Editor'
import { place } from '../../lib/suggestions'

/** Everything the details panel shows except the text itself. */
function sameMeta(a: Chapter, b: Chapter) {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.status === b.status &&
    a.synopsis === b.synopsis &&
    a.povId === b.povId &&
    a.wordGoal === b.wordGoal &&
    a.releaseDate === b.releaseDate &&
    a.snapshots === b.snapshots &&
    a.suggestions === b.suggestions
  )
}

/** The chapter's current text, read at the moment it is needed. */
const bodyOf = (id: string) => useStore.getState().project?.chapters.find((c) => c.id === id)?.body ?? ''

interface InspectorProps {
  ch: Chapter
  review: Reviewing
  editor: RefObject<EditorHandle | null>
  onClose: () => void
}

/** The title or synopsis suggestions of a chapter, beside the fields they are about. */
function DetailSuggestions({ ch, review }: { ch: Chapter; review: Reviewing }) {
  return ch.suggestions
    .filter((s) => s.kind === 'title' || s.kind === 'synopsis')
    .map((s) => <SuggestionItem key={s.id} placed={place(ch, s)} review={review} />)
}

/** Re-renders only when the chapter's details change, not on every keystroke. */
export const Inspector = memo(
  function Inspector({ ch, review, editor, onClose }: InspectorProps) {
    const entities = useStore((s) => s.project!.entities)
    const [tab, setTab] = useState<'details' | 'cast' | 'history' | 'review'>('details')
    const [peek, setPeek] = useState<string | null>(null)
    const chars = useMemo(() => entities.filter((e) => e.kind === 'character'), [entities])

    const copyForAI = async () => {
      const ok = await copyText(chapterContext(useStore.getState().project!, ch.id))
      useStore
        .getState()
        .toast(ok ? 'Copied chapter context for an AI assistant' : 'Copy failed', { tone: ok ? 'success' : 'warn' })
    }

    const show = (id: string) => {
      // On a narrow screen the panel covers the text it is about to point at.
      if (window.innerWidth <= 900) onClose()
      review.show(id)
      editor.current?.focus()
    }

    return (
      <aside className="insp" aria-label="Chapter details">
        <div className="insp-tabs">
          <div className="seg">
            <button className={tab === 'details' ? 'on' : ''} onClick={() => setTab('details')}>
              Details
            </button>
            <button className={tab === 'cast' ? 'on' : ''} onClick={() => setTab('cast')}>
              In scene <CastCount id={ch.id} />
            </button>
            <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
              Snapshots
            </button>
            <button className={tab === 'review' ? 'on' : ''} onClick={() => setTab('review')}>
              Review <ReviewCount id={ch.id} />
            </button>
          </div>
          <span className="spacer" />
          <button className="icon-btn sm insp-close" onClick={onClose} aria-label="Close panel">
            <PanelRight />
          </button>
        </div>
        <div className="insp-body">
          {tab === 'details' && (
            <>
              <div className="field">
                <label className="label">Status</label>
                <div className="status-pick">
                  {(Object.keys(STATUS_META) as ChapterStatus[]).map((s) => (
                    <button
                      key={s}
                      className={ch.status === s ? 'on' : ''}
                      style={{ '--c': STATUS_META[s].color } as CSSProperties}
                      onClick={() => patchChapter(ch.id, { status: s })}
                    >
                      {STATUS_META[s].label}
                    </button>
                  ))}
                </div>
              </div>
              <DetailSuggestions ch={ch} review={review} />
              <div className="field">
                <label className="label" htmlFor="syn">
                  Synopsis
                </label>
                <AutoTextarea
                  minRows={3}
                  value={ch.synopsis}
                  placeholder="What happens, in a sentence or two."
                  onChange={(v) => patchChapter(ch.id, { synopsis: v })}
                  ariaLabel="Synopsis"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="pov">
                  Point of view
                </label>
                <select
                  id="pov"
                  className="select"
                  value={ch.povId ?? ''}
                  onChange={(e) => patchChapter(ch.id, { povId: e.target.value || undefined })}
                >
                  <option value="">No POV set</option>
                  {chars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="two">
                <div className="field">
                  <label className="label" htmlFor="goal">
                    Word goal
                  </label>
                  <input
                    id="goal"
                    className="input"
                    type="number"
                    min={0}
                    step={100}
                    value={ch.wordGoal ?? ''}
                    placeholder="None"
                    onChange={(e) => patchChapter(ch.id, { wordGoal: Number(e.target.value) || undefined })}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="rel">
                    Release date
                  </label>
                  <input
                    id="rel"
                    className="input"
                    type="date"
                    value={ch.releaseDate ?? ''}
                    onChange={(e) => patchChapter(ch.id, { releaseDate: e.target.value || undefined })}
                  />
                </div>
              </div>
              <div className="divider" />
              <button className="btn ai-btn" onClick={copyForAI}>
                <Bot /> Copy context for AI
              </button>
              <p className="faint tiny" style={{ marginTop: '0.5rem' }}>
                Copies the premise, the last chapters, everyone in this scene, open foreshadowing and this chapter’s
                text as Markdown. Paste it into any assistant.
              </p>
              <button
                className="btn ai-btn"
                style={{ marginTop: '0.6rem' }}
                onClick={async () => {
                  const clean = stripNotes(bodyOf(ch.id))
                  const ok = await copyRich(renderMarkdown(clean), clean.replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1'))
                  useStore.getState().toast(ok ? 'Copied, ready to paste into your posting site' : 'Copy failed', {
                    tone: ok ? 'success' : 'warn',
                  })
                }}
              >
                <Copy /> Copy for posting
              </button>
              <p className="faint tiny" style={{ marginTop: '0.5rem' }}>
                Formatted text without your notes or TODOs, for Royal Road, Wattpad, Webnovel, Patreon and similar.
              </p>
              <div className="divider" />
              <div className="faint small">
                Created {relTime(ch.createdAt)} · edited {relTime(ch.updatedAt)}
              </div>
            </>
          )}
          {tab === 'cast' && <CastList id={ch.id} onPeek={setPeek} />}
          {tab === 'history' && <Snapshots ch={ch} />}
          {tab === 'review' && <ReviewTab id={ch.id} review={review} onShow={show} />}
        </div>
        {peek && <Peek id={peek} onClose={() => setPeek(null)} />}
      </aside>
    )
  },
  (a, b) => a.onClose === b.onClose && a.review === b.review && sameMeta(a.ch, b.ch),
)
