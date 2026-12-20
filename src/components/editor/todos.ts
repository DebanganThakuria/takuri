import {
  Decoration,
  MatchDecorator,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view'

const todoMatcher = new MatchDecorator({
  regexp: /^>\s*TODO:?.*$|%%[^%]*%%/gim,
  decoration: () => Decoration.mark({ class: 'cm-todo' }),
})
/** Highlights notes to self: > TODO lines and %% comments %%. */
export const todos = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = todoMatcher.createDeco(view)
    }
    update(u: ViewUpdate) {
      this.decorations = todoMatcher.updateDeco(u, this.decorations)
    }
  },
  { decorations: (v) => v.decorations },
)
