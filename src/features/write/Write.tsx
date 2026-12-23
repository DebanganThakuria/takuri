import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import {
  addChapter,
  addEntity,
  chapterNumber,
  orderedChapters,
  setChapterBody,
  takeSnapshot,
  flushWordLog,
} from '../../lib/actions'
import { fmtNum } from '../../lib/util'
import { wordsOf } from '../../lib/cache'
import { Editor, type EditorHandle } from '../../components/editor/Editor'
import { PROSE_FONTS } from '../../components/editor/fonts'
import { ChapterTree } from './ChapterTree'
import { CompareRewrite } from './CompareRewrite'
import { Inspector } from './Inspector'
import { Preview } from './Preview'
import { SuggestionCard } from './SuggestionCard'
import { useReview } from './useReview'
import { WriteBar } from './WriteBar'
import '../../styles/write.css'

/** The writing screen: chapter tree, editor or preview, and the chapter details panel. */
export function Write({ chapterId }: { chapterId?: string }) {
  const p = useStore((s) => s.project)!
  const settings = useStore((s) => s.settings)
  const focus = useStore((s) => s.focusMode)
  const chapters = useMemo(() => orderedChapters(p), [p])
  const ch = p.chapters.find((c) => c.id === chapterId)
  const [treeOpen, setTreeOpen] = useState(() => window.innerWidth > 900)
  const [inspOpen, setInspOpen] = useState(() => window.innerWidth > 1200)
  const closeInspector = useCallback(() => setInspOpen(false), [setInspOpen])
  const editor = useRef<EditorHandle>(null)
  const review = useReview(ch?.id, editor)
  const comparing = ch?.suggestions.find((s) => s.id === review.comparing)

  // Pick a chapter when none is chosen: the last one written in, or the first.
  useEffect(() => {
    if (ch) return
    const written = chapters.filter((c) => c.body.trim())
    const pick = written.length ? written.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)) : chapters[0]
    if (pick) go('write', pick.id)
  }, [ch, chapters])

  // Settle the word count, and optionally snapshot, when leaving a chapter.
  useEffect(() => {
    if (!chapterId) return
    return () => {
      flushWordLog()
      if (useStore.getState().settings.snapshotOnLeave) takeSnapshot(chapterId, 'Auto, on leaving')
    }
  }, [chapterId])

  // Mod+Alt+Up / Mod+Alt+Down move between chapters.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        !e.altKey ||
        !(e.metaKey || e.ctrlKey) ||
        (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') ||
        !ch
      )
        return
      const i = chapters.findIndex((c) => c.id === ch.id)
      const next = chapters[e.key === 'ArrowUp' ? i - 1 : i + 1]
      if (next) {
        e.preventDefault()
        go('write', next.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ch, chapters])

  // Counts trail typing slightly so a keystroke never waits for them.
  const lagging = useDeferredValue(ch)
  const words = lagging ? wordsOf(lagging) : 0
  const mode = settings.editorMode

  return (
    <div
      className={`write ${treeOpen && !focus ? 'tree-open' : ''} ${inspOpen && !focus ? 'insp-open' : ''}`}
      style={
        {
          '--prose-font': PROSE_FONTS[settings.editorFont],
          '--prose-size': `${settings.editorSize}px`,
          '--prose-lh': settings.editorLineHeight,
          '--prose-width': `${settings.editorWidth}px`,
        } as CSSProperties
      }
    >
      {!focus && <ChapterTree activeId={ch?.id} onPick={() => window.innerWidth < 900 && setTreeOpen(false)} />}
      <section className="write-main">
        <WriteBar
          chapterId={ch?.id}
          chapterNo={ch ? chapterNumber(p, ch.id) : 0}
          title={ch?.title ?? ''}
          focus={focus}
          treeOpen={treeOpen}
          inspOpen={inspOpen}
          setTreeOpen={setTreeOpen}
          setInspOpen={setInspOpen}
        />
        {ch?.wordGoal ? (
          <div className="goal-track" title={`${fmtNum(words)} of ${fmtNum(ch.wordGoal)} words`}>
            <span style={{ width: `${Math.min(100, (words / ch.wordGoal) * 100)}%` }} />
          </div>
        ) : null}
        {ch ? (
          <div className={`write-body mode-${mode}`}>
            {mode !== 'preview' && (
              <div className="pane editor-pane">
                <Editor
                  ref={editor}
                  review={{ suggestions: ch.suggestions, onStep: review.step, onOpen: review.open }}
                  docKey={ch.id}
                  value={ch.body}
                  heading={{ kicker: `Chapter ${chapterNumber(p, ch.id)}`, title: ch.title }}
                  onChange={(v) => setChapterBody(ch.id, v)}
                  onNavigate={(dir) => {
                    const i = chapters.findIndex((c) => c.id === ch.id)
                    const next = chapters[i + dir]
                    if (next) go('write', next.id)
                  }}
                  placeholder="Begin your chapter. Type [[ to link a character or place."
                  onOpenEntity={(id) => {
                    const e = p.entities.find((x) => x.id === id)
                    if (e) go('codex', e.kind, e.id)
                  }}
                  onMissingEntity={(name) => {
                    const e = addEntity('character', name)
                    useStore
                      .getState()
                      .toast(`Created ${name} as a character. Change the kind in the codex if needed.`, {
                        tone: 'success',
                      })
                    go('codex', e.kind, e.id)
                  }}
                />
              </div>
            )}
            {mode !== 'write' && <Preview body={ch.body} title={ch.title} />}
          </div>
        ) : (
          <div className="empty">
            <Spot kind="write" />
            <h3>No chapters yet</h3>
            <button className="btn btn-primary" onClick={() => go('write', addChapter().id)}>
              <Plus /> New chapter
            </button>
          </div>
        )}
        {ch && settings.showWordCount && (
          <div className="write-status">
            <span>{fmtNum(words)} words</span>
            {ch.wordGoal ? <span>· goal {fmtNum(ch.wordGoal)}</span> : null}
            <span className="hide-sm">· {Math.max(1, Math.round(words / 238))} min read</span>
            <span className="hide-sm">· {chapters.length} chapters</span>
          </div>
        )}
      </section>
      {ch && !focus && <Inspector ch={ch} review={review} editor={editor} onClose={closeInspector} />}
      {ch && review.card && (
        <SuggestionCard key={review.card.id} chapter={ch} card={review.card} review={review} editor={editor} />
      )}
      {comparing && <CompareRewrite key={comparing.id} suggestion={comparing} review={review} />}
      {!focus && (treeOpen || inspOpen) && (
        <div
          className="write-scrim"
          onClick={() => {
            setTreeOpen(false)
            setInspOpen(false)
          }}
        />
      )}
    </div>
  )
}
