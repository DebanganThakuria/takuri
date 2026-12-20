import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'

/** The chapter number line and title typeset above the text. */
export interface Heading {
  kicker: string
  title: string
}
/** Sets or clears the typeset heading. */
export const setHeading = StateEffect.define<Heading | null>()
class HeadingWidget extends WidgetType {
  readonly h: Heading
  constructor(h: Heading) {
    super()
    this.h = h
  }
  eq(o: HeadingWidget) {
    return o.h.kicker === this.h.kicker && o.h.title === this.h.title
  }
  toDOM() {
    const d = document.createElement('div')
    d.className = 'cm-chapter-head'
    const k = document.createElement('div')
    k.className = 'cm-chapter-kicker'
    k.textContent = this.h.kicker
    const title = document.createElement('div')
    title.className = 'cm-chapter-title'
    title.textContent = this.h.title
    const r = document.createElement('div')
    r.className = 'cm-chapter-rule'
    d.append(k, title, r)
    return d
  }
  ignoreEvent() {
    return true
  }
}
/** Holds the chapter heading widget drawn above the first line. */
export const headingField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects)
      if (e.is(setHeading))
        return e.value
          ? Decoration.set([Decoration.widget({ widget: new HeadingWidget(e.value), block: true, side: -1 }).range(0)])
          : Decoration.none
    return deco.map(tr.changes)
  },
  provide: (f) => EditorView.decorations.from(f),
})
