import {
  Decoration,
  MatchDecorator,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view'

class BreakWidget extends WidgetType {
  toDOM() {
    const s = document.createElement('span')
    s.className = 'cm-scenebreak'
    s.textContent = '❦'
    return s
  }
}
const breakMatcher = new MatchDecorator({
  regexp: /^(\*\s*\*\s*\*|---|\* \* \*)$/gm,
  decoration: () => Decoration.replace({ widget: new BreakWidget() }),
})
/** Draws scene breaks (*** or ---) as an ornament. */
export const sceneBreaks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = breakMatcher.createDeco(view)
    }
    update(u: ViewUpdate) {
      this.decorations = breakMatcher.updateDeco(u, this.decorations)
    }
  },
  { decorations: (v) => v.decorations },
)
