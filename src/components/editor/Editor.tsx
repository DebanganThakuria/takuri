import { useEffect, useImperativeHandle, useRef, type CSSProperties, type Ref } from 'react'
import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { autocompletion, closeBrackets } from '@codemirror/autocomplete'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import type { Review } from '../../lib/actions'
import type { Edit } from '../../lib/anchor'
import { useLatest } from '../../lib/hooks'
import { useStore } from '../../lib/store'
import type { Resolution } from '../../lib/suggestions'
import type { Suggestion } from '../../lib/types'
import { forgetSelection, noteSelection } from '../../lib/writerSelection'
import { headingField, setHeading, type Heading } from './chapterHeading'
import { PROSE_FONTS } from './fonts'
import { proseHighlighting } from './highlight'
import { leaveQuotes } from './leaveQuotes'
import { dispatchResolution, followStory, markSuggestion, reviewStepOf, reviewing, stepSuggestion } from './review'
import { sceneBreaks } from './sceneBreaks'
import { smartQuotes } from './smartQuotes'
import { todos } from './todos'
import { typewriter } from './typewriter'
import { entityCompletions, wikiLinks } from './wikiLinks'
import '../../styles/editor.css'

/** What an editor shows of the assistant's suggestions, and what it tells about them. */
interface Reviewed {
  suggestions: Suggestion[]
  /** The writer accepted or rejected in the editor, or undid or redid that (`undoing`). */
  onStep: (review: Review, undoing: boolean) => void
  /** The writer asked for the card of a suggestion; `focus` when by keyboard. */
  onOpen: (id: string, focus: boolean) => void
}

/** What the screen around an editor can ask of it. */
export interface EditorHandle {
  /** The text as the editor has it. */
  text: () => string
  /** Accepts (with its edits) or rejects, as a step of the editor's history. */
  resolve: (resolution: Resolution, edits: Edit[], snapshot?: string) => void
  /** Marks a suggestion's passage as the one looked at (or none), scrolling to it when asked. */
  mark: (id: string | null, scroll?: boolean) => void
  /** Where a suggestion's passage is on screen, when it is there. */
  rectOf: (id: string) => DOMRect | undefined
  /** Moves to the next or previous suggestion and opens its card. */
  step: (dir: 1 | -1) => void
  focus: () => void
}

interface EditorProps {
  review?: Reviewed
  ref?: Ref<EditorHandle>
  heading?: Heading
  autoFocus?: boolean
  /** Move to the previous (-1) or next (1) document. */
  onNavigate?: (dir: -1 | 1) => void
  docKey: string
  value: string
  onChange: (v: string) => void
  onOpenEntity?: (id: string) => void
  onMissingEntity?: (name: string) => void
  placeholder?: string
}

/** The extensions that follow the writer's settings, swapped in place when they change. */
function settingsExtensions(spellcheck: boolean, quotes: boolean, typewriterScroll: boolean): Extension[] {
  const ext: Extension[] = [
    EditorView.contentAttributes.of({
      'aria-label': 'Chapter text',
      spellcheck: String(spellcheck),
      autocorrect: 'on',
      autocapitalize: 'sentences',
    }),
  ]
  if (quotes) ext.push(Prec.highest(smartQuotes))
  if (typewriterScroll) ext.push(typewriter)
  return ext
}

const NONE: Suggestion[] = []

/** The Markdown prose editor. Each document (`docKey`) gets its own CodeMirror view and history. */
export function Editor(props: EditorProps) {
  return <DocumentEditor key={props.docKey} {...props} />
}

function DocumentEditor({
  docKey,
  value,
  onChange,
  onOpenEntity,
  onMissingEntity,
  placeholder,
  autoFocus = true,
  onNavigate,
  heading,
  review,
  ref,
}: EditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useLatest(onChange)
  const navRef = useLatest(onNavigate)
  const linkRef = useLatest({ onOpenEntity, onMissingEntity })
  const initial = useRef({ docKey, value, placeholder, autoFocus })
  const settings = useStore((s) => s.settings)
  const { spellcheck, smartQuotes: quotes, typewriter: typewriterScroll } = settings
  const options = useRef(new Compartment())
  const external = useRef(false)
  const reviewRef = useLatest(review)
  const suggestions = review?.suggestions

  useImperativeHandle(ref, () => {
    const view = () => viewRef.current!
    return {
      text: () => view().state.doc.toString(),
      resolve: (resolution, edits, snapshot) => dispatchResolution(view(), resolution, edits, snapshot),
      mark: (id, scroll) => markSuggestion(view(), id, scroll),
      rectOf: (id) => {
        // A passage over several paragraphs is marked in several pieces.
        const pieces = Array.from(view().dom.querySelectorAll(`[data-suggestion="${CSS.escape(id)}"]`), (el) =>
          el.getBoundingClientRect(),
        )
        if (!pieces.length) return
        const left = Math.min(...pieces.map((r) => r.left))
        const top = pieces[0].top
        const width = Math.max(...pieces.map((r) => r.right)) - left
        return new DOMRect(left, top, width, pieces.at(-1)!.bottom - top)
      },
      step: (dir) => void stepSuggestion(view(), dir, (id, focus) => reviewRef.current?.onOpen(id, focus)),
      focus: () => view().focus(),
    }
  }, [reviewRef])

  // Create the view once for this document.
  useEffect(() => {
    const { docKey: docId, value: doc, placeholder: hint, autoFocus: focusOnOpen } = initial.current
    const state = EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        closeBrackets(),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage }),
        proseHighlighting,
        headingField,
        wikiLinks,
        todos,
        sceneBreaks,
        search({ top: true }),
        autocompletion({ override: [entityCompletions], icons: false }),
        cmPlaceholder(hint ?? 'Begin…'),
        Prec.highest(
          keymap.of([
            { key: 'Mod-Alt-ArrowUp', run: () => (navRef.current ? (navRef.current(-1), true) : false) },
            { key: 'Mod-Alt-ArrowDown', run: () => (navRef.current ? (navRef.current(1), true) : false) },
          ]),
        ),
        leaveQuotes,
        reviewing((id, focus) => reviewRef.current?.onOpen(id, focus)),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
        options.current.of([]),
        EditorView.updateListener.of((u) => {
          if (!external.current) {
            const steps = u.transactions.map(reviewStepOf).filter((s) => s !== undefined)
            for (const { review: made, undoing } of steps) reviewRef.current?.onStep(made, undoing)
            if (u.docChanged && !steps.length) onChangeRef.current(u.state.doc.toString())
          }
          if (u.selectionSet || u.docChanged) {
            const { from, to } = u.state.selection.main
            noteSelection({ docId, from, to, text: u.state.sliceDoc(from, to) })
          }
        }),
        EditorView.domEventHandlers({
          mousedown(e) {
            if (!(e.metaKey || e.ctrlKey)) return false
            const el = (e.target as HTMLElement).closest('.cm-wikilink') as HTMLElement | null
            if (!el) return false
            e.preventDefault()
            if (el.dataset.entity) linkRef.current.onOpenEntity?.(el.dataset.entity)
            else if (el.dataset.missing) linkRef.current.onMissingEntity?.(el.dataset.missing)
            return true
          },
        }),
      ],
    })
    const view = new EditorView({ state, parent: host.current! })
    viewRef.current = view
    if (focusOnOpen) {
      view.focus()
      view.dispatch({ selection: { anchor: state.doc.length }, scrollIntoView: true })
    }
    return () => {
      forgetSelection(docId)
      view.destroy()
      viewRef.current = null
    }
  }, [onChangeRef, navRef, linkRef, reviewRef])

  // Apply the writer's settings now, and again whenever they change.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: options.current.reconfigure(settingsExtensions(spellcheck, quotes, typewriterScroll)),
    })
  }, [spellcheck, quotes, typewriterScroll])

  // Keep the typeset heading in step with the chapter's number and title.
  const kicker = heading?.kicker
  const headingTitle = heading?.title
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: setHeading.of(kicker !== undefined ? { kicker, title: headingTitle || 'Untitled' } : null),
    })
  }, [kicker, headingTitle])

  // Follow changes made elsewhere: undo from the app, folder sync, snapshot restore, the assistant.
  useEffect(() => {
    const v = viewRef.current
    if (!v) return
    external.current = true
    followStory(v, value, suggestions ?? NONE)
    external.current = false
  }, [value, suggestions])

  return (
    <div
      ref={host}
      className="editor-host"
      style={
        {
          '--prose-font': PROSE_FONTS[settings.editorFont],
          '--prose-size': `${settings.editorSize}px`,
          '--prose-lh': settings.editorLineHeight,
          '--prose-width': `${settings.editorWidth}px`,
        } as CSSProperties
      }
    />
  )
}
