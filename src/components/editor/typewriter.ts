import { EditorView } from '@codemirror/view'

/** Typewriter scrolling: keeps the cursor line in the middle of the view. */
export const typewriter = EditorView.updateListener.of((u) => {
  if (!u.selectionSet && !u.docChanged) return
  const head = u.state.selection.main.head
  u.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) })
})
