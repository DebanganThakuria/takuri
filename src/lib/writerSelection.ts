// What the writer has selected in the open editor, kept where code outside React can ask for it.

/** A selection, or the cursor when `text` is empty. `docId` is the chapter or entry being edited. */
export interface WriterSelection {
  docId: string
  from: number
  to: number
  text: string
}

let current: WriterSelection | null = null

/** Records the selection of the editor on screen. */
export function noteSelection(selection: WriterSelection) {
  current = selection
}

/** Drops the selection of an editor that is closing. */
export function forgetSelection(docId: string) {
  if (current?.docId === docId) current = null
}

/** The selection of the editor on screen, or null when none has been made. */
export const readSelection = () => current
