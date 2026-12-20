import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import {
  Decoration,
  MatchDecorator,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view'
import { KIND_META, findEntityByName } from '../../lib/actions'
import { useStore } from '../../lib/store'
import type { Entity } from '../../lib/types'

const bracket = Decoration.mark({ class: 'cm-wl-br' })
const linkMatcher = new MatchDecorator({
  regexp: /\[\[([^\]|#\n]+)(?:[|#]([^\]\n]*))?\]\]/g,
  decorate: (add, from, to, m) => {
    const p = useStore.getState().project
    const e = p ? findEntityByName(p, m[1]) : undefined
    const mark = Decoration.mark({
      class: e ? 'cm-wikilink' : 'cm-wikilink missing',
      attributes: e
        ? {
            style: `--wl:${e.color}`,
            'data-entity': e.id,
            'data-kind': e.kind,
            title: `${e.name}: ${e.summary || KIND_META[e.kind].label} (⌘-click to open)`,
          }
        : {
            style: '--wl:var(--text-3)',
            title: 'No codex entry with this name yet (⌘-click to create)',
            'data-missing': m[1],
          },
    })
    add(from, to, mark)
    add(from, from + 2, bracket)
    add(to - 2, to, bracket)
  },
})
/** Renders [[Wiki links]] as chips in the colour of the codex entry they name. */
export const wikiLinks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = linkMatcher.createDeco(view)
    }
    update(u: ViewUpdate) {
      this.decorations = linkMatcher.updateDeco(u, this.decorations)
    }
  },
  { decorations: (v) => v.decorations },
)

/** Insert a linked name and leave the cursor after the closing brackets. */
function applyLink(name: string) {
  return (view: EditorView, _c: Completion, from: number, to: number) => {
    const closed = view.state.sliceDoc(to, to + 2) === ']]'
    const insert = closed ? name : name + ']]'
    const end = from + name.length + 2
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: end }, userEvent: 'input.complete' })
  }
}

/** Completes codex names and aliases after [[. */
export function entityCompletions(ctx: CompletionContext): CompletionResult | null {
  const m = ctx.matchBefore(/\[\[[^\]\n]*$/)
  if (!m) return null
  const p = useStore.getState().project
  if (!p) return null
  return {
    from: m.from + 2,
    options: p.entities.flatMap((e: Entity) => [
      {
        label: e.name,
        detail: KIND_META[e.kind].label,
        info: e.summary || undefined,
        apply: applyLink(e.name),
        boost: e.kind === 'character' ? 2 : 0,
      },
      ...e.aliases.map((a) => ({ label: a, detail: `→ ${e.name}`, apply: applyLink(a) })),
    ]),
    validFor: /^[^\]\n]*$/,
  }
}
