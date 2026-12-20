import { useEffect, useRef, type CSSProperties } from 'react'
import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { autocompletion, closeBrackets } from '@codemirror/autocomplete'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { useLatest } from '../../lib/hooks'
import { useStore } from '../../lib/store'
import { headingField, setHeading, type Heading } from './chapterHeading'
import { PROSE_FONTS } from './fonts'
import { proseHighlighting } from './highlight'
import { leaveQuotes } from './leaveQuotes'
import { sceneBreaks } from './sceneBreaks'
import { smartQuotes } from './smartQuotes'
import { todos } from './todos'
import { typewriter } from './typewriter'
import { entityCompletions, wikiLinks } from './wikiLinks'
import '../../styles/editor.css'

interface EditorProps {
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

/** The Markdown prose editor. Each document (`docKey`) gets its own CodeMirror view and history. */
export function Editor(props: EditorProps) {
  return <DocumentEditor key={props.docKey} {...props} />
}

function DocumentEditor({
  value,
  onChange,
  onOpenEntity,
  onMissingEntity,
  placeholder,
  autoFocus = true,
  onNavigate,
  heading,
}: EditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useLatest(onChange)
  const navRef = useLatest(onNavigate)
  const linkRef = useLatest({ onOpenEntity, onMissingEntity })
  const initial = useRef({ value, placeholder, autoFocus })
  const settings = useStore((s) => s.settings)
  const { spellcheck, smartQuotes: quotes, typewriter: typewriterScroll } = settings
  const options = useRef(new Compartment())
  const external = useRef(false)

  // Create the view once for this document.
  useEffect(() => {
    const { value: doc, placeholder: hint, autoFocus: focusOnOpen } = initial.current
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
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
        options.current.of([]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !external.current) onChangeRef.current(u.state.doc.toString())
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
      view.destroy()
      viewRef.current = null
    }
  }, [onChangeRef, navRef, linkRef])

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

  // Accept outside changes (undo from the app, folder sync, snapshot restore).
  useEffect(() => {
    const v = viewRef.current
    if (!v) return
    const cur = v.state.doc.toString()
    if (cur !== value) {
      external.current = true
      const head = Math.min(v.state.selection.main.head, value.length)
      v.dispatch({ changes: { from: 0, to: cur.length, insert: value }, selection: { anchor: head } })
      external.current = false
    }
  }, [value])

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
