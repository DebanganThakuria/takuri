import { EditorView } from '@codemirror/view'

/** Curly quotes and em-dash-free typography as you type. */
export const smartQuotes = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== '"' && text !== "'") return false
  const line = view.state.doc.lineAt(from)
  const node = line.text
  if (node.startsWith('    ') || node.startsWith('```') || node.startsWith('---')) return false
  const before = view.state.sliceDoc(Math.max(0, from - 1), from)
  const opening = !before || /[\s([{\u2014\u2013-]/.test(before)
  const ch = text === '"' ? (opening ? '“' : '”') : opening ? '‘' : '’'
  view.dispatch({ changes: { from, to, insert: ch }, selection: { anchor: from + 1 }, userEvent: 'input.type' })
  return true
})
