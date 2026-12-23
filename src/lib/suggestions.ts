// Suggestions on a chapter: where each one stands, and what accepting or rejecting it does. Prose changes only
// here, only when the writer accepts, and only exactly the quoted text.

import { applyEdits, editBetween, followEdits, locate, type Edit, type Range } from './anchor'
import type { Chapter, Project, Suggestion } from './types'

/** What a suggestion of each kind is called. */
export const SUGGESTION_LABELS: Record<Suggestion['kind'], string> = {
  fix: 'Fix',
  rewrite: 'Rewrite',
  note: 'Note',
  title: 'Title',
  synopsis: 'Synopsis',
}

/** A suggestion on the chapter as a whole, as opposed to a passage of its text. */
const isWhole = (s: Suggestion) => s.kind === 'title' || s.kind === 'synopsis' || (s.kind === 'note' && !s.quote)

/**
 * A suggestion with where it stands: a passage, the chapter as a whole (`range` absent), or out of date, when
 * what it was made about has changed. An out-of-date suggestion can never be accepted.
 */
export interface Placed {
  suggestion: Suggestion
  range?: Range
  outdated: boolean
}

/** Where one suggestion stands in its chapter. */
export function place(c: Chapter, suggestion: Suggestion): Placed {
  if (suggestion.kind === 'title' || suggestion.kind === 'synopsis')
    return { suggestion, outdated: c[suggestion.kind] !== suggestion.quote }
  if (isWhole(suggestion)) return { suggestion, outdated: false }
  const range = locate(c.body, suggestion) ?? undefined
  return { suggestion, range, outdated: !range }
}

/** A chapter's suggestions: those on the whole chapter, then those in the text in order, then the outdated. */
export function placed(c: Chapter): Placed[] {
  const rank = (p: Placed) => (p.outdated ? Infinity : (p.range?.from ?? -1))
  return c.suggestions.map((s) => place(c, s)).toSorted((a, b) => rank(a) - rank(b) || 0)
}

/** What leaves a chapter when suggestions are accepted or rejected, kept so that it can be put back. */
export interface Resolution {
  suggestions: Suggestion[]
  title?: { before: string; after: string }
  synopsis?: { before: string; after: string }
}

/** What accepting suggestions does: the replacements in the text, and what leaves the chapter. */
export interface Acceptance {
  edits: Edit[]
  resolution: Resolution
}

/**
 * Plans accepting the suggestions `ids`, all against the chapter as it reads now. Those that are out of date,
 * are notes, or overlap one accepted before them in the text are left as they are. `replacement` is the
 * writer's own wording of a single suggestion.
 */
export function planAccept(c: Chapter, ids: readonly string[], replacement?: string): Acceptance {
  const edits: Edit[] = []
  const resolution: Resolution = { suggestions: [] }
  let end = 0
  for (const { suggestion: s, range, outdated } of placed(c)) {
    if (!ids.includes(s.id) || outdated || s.kind === 'note') continue
    const text = replacement ?? s.text
    if (s.kind === 'title' || s.kind === 'synopsis') {
      if (resolution[s.kind]) continue
      resolution[s.kind] = { before: c[s.kind], after: text }
    } else {
      if (range!.from < end) continue
      end = range!.to
      edits.push({ ...range!, insert: text })
    }
    resolution.suggestions.push(s)
  }
  return { edits, resolution }
}

/** Plans rejecting the suggestions `ids`: they leave, and nothing else changes. */
export function planReject(c: Chapter, ids: readonly string[]): Resolution {
  return { suggestions: c.suggestions.filter((s) => ids.includes(s.id)) }
}

/**
 * Gives a chapter in a draft new text. Suggestions whose passage the change left alone move with it, so
 * writing beside one does not put it out of date. `edits` says exactly what changed, when that is known.
 */
export function setBody(c: Chapter, body: string, edits?: readonly Edit[]) {
  if (c.suggestions.length) {
    // The edits are trusted only if they account for the whole change.
    const made = edits && applyEdits(c.body, edits) === body ? edits : [editBetween(c.body, body)]
    for (const s of c.suggestions) {
      if (isWhole(s)) continue
      const moved = followEdits(c.body, body, made, s)
      if (moved) Object.assign(s, { prefix: moved.prefix, suffix: moved.suffix })
    }
  }
  c.body = body
}

/** Takes a resolution out of a chapter in a draft, which now reads `body`. */
export function resolve(c: Chapter, { suggestions, title, synopsis }: Resolution, body: string, edits?: Edit[]) {
  const gone = new Set(suggestions.map((s) => s.id))
  c.suggestions = c.suggestions.filter((s) => !gone.has(s.id))
  setBody(c, body, edits)
  if (title) c.title = title.after
  if (synopsis) c.synopsis = synopsis.after
}

/** Puts a resolution back into a chapter in a draft, which reads `body` again. */
export function restore(c: Chapter, { suggestions, title, synopsis }: Resolution, body: string) {
  setBody(c, body)
  const here = new Set(c.suggestions.map((s) => s.id))
  c.suggestions.push(...suggestions.filter((s) => !here.has(s.id)))
  if (title) c.title = title.before
  if (synopsis) c.synopsis = synopsis.before
}

/** The story without any suggestions, for exports: they are between the writer and the assistant. */
export function withoutSuggestions(p: Project): Project {
  return { ...p, chapters: p.chapters.map((c) => ({ ...c, suggestions: [] })) }
}
