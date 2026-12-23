// Suggestions: the only way the assistant has anything to say about the writer's prose, titles and synopses.
// Nothing here changes them; the writer accepts or rejects each one in Takuri.

import { anchorAt, occurrences, type Range } from '../../anchor'
import { place, planReject, resolve } from '../../suggestions'
import type { Chapter, Project, Suggestion } from '../../types'
import { now, plural, uid } from '../../util'
import { page } from '../page'
import { applyChange, find, ToolError, type Handler } from '../tool'

const PER_PAGE = 50
/** A longer passage than this is a rewrite, not a fix. */
const MAX_FIX = 1000

/** A passage as a call quotes it. */
interface Quoted {
  quote: string
  prefix?: string
  suffix?: string
}

/** Where the one passage a call quotes is, or an error saying how to quote it so that there is one. */
function findPassage(c: Chapter, { quote, prefix = '', suffix = '' }: Quoted, at: string): Range {
  const found = occurrences(c.body, prefix + quote + suffix)
  if (found.length === 1) return { from: found[0] + prefix.length, to: found[0] + prefix.length + quote.length }
  if (found.length)
    throw new ToolError(
      `${at}: that quote appears ${found.length} times in the chapter. Add prefix or suffix, the text immediately before or after it, to say which one is meant.`,
    )
  if ((prefix || suffix) && c.body.includes(quote))
    throw new ToolError(
      `${at}: the quote is in the chapter, but not with that prefix and suffix. They must be the text immediately before and after it, copied exactly.`,
    )
  throw new ToolError(
    `${at}: that quote is not in the chapter as it reads now. Copy it exactly from read_chapter: curly quotes “ ” ’ are not the straight ones " ', and spaces and line breaks count.`,
  )
}

const chapterOf = (p: Project, id: string) => find(p.chapters, id, 'chapter', 'list_chapters')

/** Adds suggestions to a chapter as one assistant change. */
function add(chapterId: string, summary: string, suggestions: Omit<Suggestion, 'id' | 'at'>[]) {
  const added = suggestions.map((s) => ({ id: uid('sug'), ...s, at: now() }))
  applyChange(summary, (d) => void d.chapters.find((c) => c.id === chapterId)!.suggestions.push(...added))
  return { suggestionIds: added.map((s) => s.id) }
}

interface EditInput extends Quoted {
  replacement: string
  reason: string
}

function suggestEdits(
  { chapterId, kind, edits }: { chapterId: string; kind: 'fix' | 'rewrite'; edits: EditInput[] },
  p: Project,
) {
  const c = chapterOf(p, chapterId)
  if (kind === 'rewrite' && edits.length > 1)
    throw new ToolError('Suggest one rewrite per call. Several small changes are fixes.')
  const ranges: Range[] = []
  const suggestions = edits.map((edit, i) => {
    const at = `edits[${i}]`
    if (edit.replacement === edit.quote) throw new ToolError(`${at}: the replacement is the same as the quote.`)
    if (kind === 'fix' && edit.quote.length > MAX_FIX)
      throw new ToolError(`${at}: a fix quotes at most ${MAX_FIX} characters. Quote less, or make it a rewrite.`)
    const range = findPassage(c, edit, at)
    const clash = ranges.findIndex((r) => r.from < range.to && range.from < r.to)
    if (clash >= 0) throw new ToolError(`${at} overlaps edits[${clash}]. Put both changes into one edit.`)
    ranges.push(range)
    return { kind, ...anchorAt(c.body, range), text: edit.replacement, reason: edit.reason }
  })
  const what = kind === 'rewrite' ? 'a rewrite' : plural(edits.length, 'fix', 'fixes')
  return add(chapterId, `Suggested ${what} in ${c.title}`, suggestions)
}

function leaveNotes(
  { chapterId, notes }: { chapterId: string; notes: (Partial<Quoted> & { note: string })[] },
  p: Project,
) {
  const c = chapterOf(p, chapterId)
  const suggestions = notes.map(({ note, quote, prefix, suffix }, i) => {
    if (!quote && (prefix || suffix)) throw new ToolError(`notes[${i}]: prefix and suffix go with a quote.`)
    const anchor = quote
      ? anchorAt(c.body, findPassage(c, { quote, prefix, suffix }, `notes[${i}]`))
      : { quote: '', prefix: '', suffix: '' }
    return { kind: 'note' as const, ...anchor, text: note, reason: '' }
  })
  return add(chapterId, `Left ${plural(notes.length, 'note')} on ${c.title}`, suggestions)
}

function suggestDetails(input: { chapterId: string; title?: string; synopsis?: string; reason: string }, p: Project) {
  const c = chapterOf(p, input.chapterId)
  const suggestions = (['title', 'synopsis'] as const).flatMap((kind) => {
    const text = input[kind]
    if (text === undefined) return []
    if (text === c[kind]) throw new ToolError(`That is the chapter’s ${kind} already.`)
    return [{ kind, quote: c[kind], prefix: '', suffix: '', text, reason: input.reason }]
  })
  if (!suggestions.length) throw new ToolError('Give a title, a synopsis or both.')
  const what = suggestions.map((s) => `a ${s.kind}`).join(' and ')
  return add(c.id, `Suggested ${what} for ${c.title}`, suggestions)
}

function listSuggestions({ chapterId, cursor }: { chapterId?: string; cursor?: string }, p: Project) {
  const chapters = chapterId ? [chapterOf(p, chapterId)] : p.chapters
  const rows = chapters.flatMap((c) =>
    c.suggestions.map((s) => ({
      suggestionId: s.id,
      chapterId: c.id,
      chapter: c.title,
      kind: s.kind,
      status: place(c, s).outdated ? 'out_of_date' : 'open',
      quote: s.quote,
      text: s.text,
      reason: s.reason,
    })),
  )
  const { items, ...rest } = page(rows, cursor, PER_PAGE)
  return { suggestions: items, ...rest }
}

function withdraw({ suggestionIds }: { suggestionIds: string[] }, p: Project) {
  const all = p.chapters.flatMap((c) => c.suggestions)
  for (const id of suggestionIds) find(all, id, 'open suggestion', 'list_suggestions')
  const gone = new Set(suggestionIds)
  applyChange(`Withdrew ${plural(gone.size, 'suggestion')}`, (d) => {
    for (const c of d.chapters) resolve(c, planReject(c, suggestionIds), c.body)
  })
  return { withdrawn: [...gone] }
}

/** The handlers of the suggestion tools. */
export const suggestionTools = {
  suggest_edits: suggestEdits,
  leave_notes: leaveNotes,
  suggest_title_or_synopsis: suggestDetails,
  list_suggestions: listSuggestions,
  withdraw_suggestions: withdraw,
} satisfies Record<string, Handler>
