import { Prec } from '@codemirror/state'
import { keymap } from '@codemirror/view'

/**
 * Enter after a "> TODO:" note starts a normal paragraph, and Enter on an
 * empty "> " line leaves the quote. Otherwise prose typed after a note would
 * silently become part of it (and be left out of exports).
 */
export const leaveQuotes = Prec.highest(
  keymap.of([
    {
      key: 'Enter',
      run: (view) => {
        const sel = view.state.selection.main
        if (!sel.empty) return false
        const line = view.state.doc.lineAt(sel.head)
        if (/^>\s*TODO\b/i.test(line.text) && sel.head === line.to) {
          view.dispatch({
            changes: { from: sel.head, insert: '\n' },
            selection: { anchor: sel.head + 1 },
            scrollIntoView: true,
            userEvent: 'input',
          })
          return true
        }
        if (/^>\s*$/.test(line.text)) {
          // Leave a blank line, otherwise Markdown keeps the next line in the quote.
          view.dispatch({
            changes: { from: line.from, to: line.to, insert: '\n' },
            selection: { anchor: line.from + 1 },
            scrollIntoView: true,
            userEvent: 'input',
          })
          return true
        }
        return false
      },
    },
  ]),
)
