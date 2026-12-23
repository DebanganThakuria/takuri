// Suggestions in the editor: the marks in the text, the keys that walk through them, and accepting or
// rejecting as steps of the editor's own history, so that its undo brings the text and the suggestion back
// together.

import { invertedEffects, isolateHistory, redo, undo } from '@codemirror/commands'
import {
  Annotation,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Text,
  type Transaction,
} from '@codemirror/state'
import { Decoration, EditorView, keymap } from '@codemirror/view'
import type { Review } from '../../lib/actions'
import { editBetween, locate, type Edit } from '../../lib/anchor'
import type { Resolution } from '../../lib/suggestions'
import type { Suggestion } from '../../lib/types'

/** Asked to open the card of a suggestion; `focus` when the writer came by keyboard. */
type OnOpen = (id: string, focus: boolean) => void

const setSuggestions = StateEffect.define<Suggestion[]>()
/** Marks one suggestion as the one being looked at, or none. */
const setActive = StateEffect.define<string | null>()
const resolved = StateEffect.define<Resolution>()
const restored = StateEffect.define<Resolution>()
/** Asks for a snapshot, under this label, before the step is applied. */
const snapshotFirst = Annotation.define<string>()

interface Shown {
  suggestions: Suggestion[]
  active: string | null
}

const shown = StateField.define<Shown>({
  create: () => ({ suggestions: [], active: null }),
  update(value, tr) {
    let { suggestions, active } = value
    for (const e of tr.effects) {
      if (e.is(setSuggestions)) suggestions = e.value
      else if (e.is(setActive)) active = e.value
      else if (e.is(resolved))
        suggestions = suggestions.filter((s) => !e.value.suggestions.some((gone) => gone.id === s.id))
      else if (e.is(restored))
        suggestions = [
          ...suggestions.filter((s) => !e.value.suggestions.some((back) => back.id === s.id)),
          ...e.value.suggestions,
        ]
    }
    return suggestions === value.suggestions && active === value.active ? value : { suggestions, active }
  },
})

/** The passages of the suggestions that can be found in the text, in order. */
function passages(doc: Text, suggestions: readonly Suggestion[]) {
  const text = suggestions.length ? doc.toString() : ''
  return suggestions
    .flatMap((s) => {
      if (s.kind === 'title' || s.kind === 'synopsis') return []
      const range = locate(text, s)
      return range ? [{ ...range, id: s.id, kind: s.kind }] : []
    })
    .toSorted((a, b) => a.from - b.from || a.to - b.to)
}

const marks = EditorView.decorations.compute(['doc', shown], (state) => {
  const { suggestions, active } = state.field(shown)
  return Decoration.set(
    passages(state.doc, suggestions).map(({ from, to, id, kind }) =>
      Decoration.mark({
        class: `cm-suggestion ${kind}${id === active ? ' active' : ''}`,
        attributes: { 'data-suggestion': id },
      }).range(from, to),
    ),
    true,
  )
})

/** Marks a suggestion's passage as the one being looked at (or none), scrolling to it when asked. */
export function markSuggestion(view: EditorView, id: string | null, scroll = false) {
  const passage = scroll
    ? passages(view.state.doc, view.state.field(shown).suggestions).find((p) => p.id === id)
    : undefined
  view.dispatch({
    effects: [setActive.of(id), ...(passage ? [EditorView.scrollIntoView(passage.from, { y: 'center' })] : [])],
  })
}

/** Moves to the next (1) or previous (-1) marked passage and opens its card, going round at the ends. */
export function stepSuggestion(view: EditorView, dir: 1 | -1, onOpen: OnOpen) {
  const all = passages(view.state.doc, view.state.field(shown).suggestions)
  if (!all.length) return false
  const { active } = view.state.field(shown)
  const at = all.findIndex((p) => p.id === active)
  const head = view.state.selection.main.head
  const from = dir === 1 ? all.findIndex((p) => p.from >= head) : all.findLastIndex((p) => p.to <= head)
  const next = at >= 0 ? at + dir : from >= 0 ? from : dir === 1 ? 0 : all.length - 1
  const passage = all[(next + all.length) % all.length]
  view.dispatch({
    selection: { anchor: passage.from },
    effects: [setActive.of(passage.id), EditorView.scrollIntoView(passage.from, { y: 'center' })],
  })
  onOpen(passage.id, true)
  return true
}

/** The extensions that show suggestions and keep accepting and rejecting them in the editor's history. */
export function reviewing(onOpen: OnOpen): Extension {
  const atCursor = (view: EditorView) => {
    const head = view.state.selection.main.head
    const passage = passages(view.state.doc, view.state.field(shown).suggestions).find(
      (p) => p.from <= head && head <= p.to,
    )
    if (passage) onOpen(passage.id, true)
    return !!passage
  }
  return [
    shown,
    marks,
    invertedEffects.of((tr) =>
      tr.effects.flatMap((e) =>
        e.is(resolved) ? [restored.of(e.value)] : e.is(restored) ? [resolved.of(e.value)] : [],
      ),
    ),
    keymap.of([
      { key: 'F8', run: (view) => stepSuggestion(view, 1, onOpen) },
      { key: 'Shift-F8', run: (view) => stepSuggestion(view, -1, onOpen) },
      { key: 'Alt-Enter', run: atCursor },
    ]),
    EditorView.domEventHandlers({
      click(event, view) {
        const mark = (event.target as HTMLElement).closest<HTMLElement>('[data-suggestion]')
        if (mark && view.state.selection.main.empty) onOpen(mark.dataset.suggestion!, false)
      },
    }),
  ]
}

/** Accepts (with its edits) or rejects in the editor, as one step of its history. */
export function dispatchResolution(view: EditorView, resolution: Resolution, edits: Edit[], snapshot?: string) {
  view.dispatch({
    changes: edits,
    effects: resolved.of(resolution),
    annotations: [isolateHistory.of('full'), ...(snapshot ? [snapshotFirst.of(snapshot)] : [])],
    userEvent: 'input.review',
  })
}

/**
 * The review step a transaction makes, if it makes one, and whether it is the editor's own undo or redo of an
 * earlier one.
 */
export function reviewStepOf(tr: Transaction): { review: Review; undoing: boolean } | undefined {
  const effect = tr.effects.find((e) => e.is(resolved) || e.is(restored))
  if (!effect) return undefined
  const edits: Edit[] = []
  tr.changes.iterChanges((from, to, _from, _to, insert) => edits.push({ from, to, insert: insert.toString() }))
  const resolution = effect.value as Resolution
  const step = effect.is(resolved) ? { resolved: resolution } : { restored: resolution }
  return {
    review: { body: tr.newDoc.toString(), edits, snapshot: tr.annotation(snapshotFirst), ...step },
    undoing: tr.isUserEvent('undo') || tr.isUserEvent('redo'),
  }
}

const ids = (suggestions: readonly Suggestion[]) =>
  suggestions
    .map((s) => s.id)
    .toSorted()
    .join()

/** The editor's next undo or redo, when it gives exactly this text and these suggestions. */
function ownStep(state: EditorState, command: typeof undo, text: string, wanted: string) {
  let found: Transaction | undefined
  command({ state, dispatch: (tr) => void (found = tr) })
  return found && found.newDoc.toString() === text && ids(found.state.field(shown).suggestions) === wanted
    ? found
    : undefined
}

/**
 * Brings the view up to date with a change made elsewhere. When that change is what the editor's own undo or
 * redo would give (the writer pressed Ctrl+Z outside the editor, say), the editor takes that step, so that its
 * history stays in step and the cursor goes where it was. Anything else replaces only what differs.
 */
export function followStory(view: EditorView, text: string, suggestions: Suggestion[]) {
  const doc = view.state.doc.toString()
  const wanted = ids(suggestions)
  if (doc !== text || ids(view.state.field(shown).suggestions) !== wanted) {
    const step = ownStep(view.state, undo, text, wanted) ?? ownStep(view.state, redo, text, wanted)
    if (step) view.dispatch(step)
    else if (doc !== text) view.dispatch({ changes: editBetween(doc, text) })
  }
  if (view.state.field(shown).suggestions !== suggestions) view.dispatch({ effects: setSuggestions.of(suggestions) })
}
