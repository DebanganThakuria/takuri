// Finding a quoted passage again in a text that has moved on. The quote must be there exactly; the text just
// before and after it tells repeats apart. Nothing is ever matched approximately: a passage that cannot be
// told for certain is not found.

/** How much text on each side of a quote is remembered. */
const CONTEXT = 40

/** A passage as it was last seen: its exact words and what stood around them. */
export interface Anchor {
  quote: string
  prefix: string
  suffix: string
}

/** A part of a text. */
export interface Range {
  from: number
  to: number
}

/** A part of a text replaced by `insert`. */
export interface Edit extends Range {
  insert: string
}

/** Where `needle` starts in `text`, overlapping starts included, up to `limit` of them. */
export function occurrences(text: string, needle: string, limit = Infinity) {
  const found: number[] = []
  for (let at = text.indexOf(needle); at >= 0 && found.length < limit; at = text.indexOf(needle, at + 1)) found.push(at)
  return found
}

/** Whether `i` falls between the two halves of one character. */
const splitsCharacter = (text: string, i: number) => /[\uDC00-\uDFFF]/.test(text.charAt(i))

/** The anchor of `range`, with as much context as it takes for the passage to be found again. */
export function anchorAt(text: string, { from, to }: Range): Anchor {
  for (let reach = CONTEXT; ; reach *= 2) {
    let start = Math.max(0, from - reach)
    let end = Math.min(text.length, to + reach)
    if (splitsCharacter(text, start)) start++
    if (splitsCharacter(text, end)) end--
    const around = text.slice(start, end)
    const whole = start === 0 && end === text.length
    if (whole || occurrences(text, around, 2).length === 1)
      return { quote: text.slice(from, to), prefix: text.slice(start, from), suffix: text.slice(to, end) }
  }
}

/**
 * Where an anchor's passage is now, or null when it is gone or cannot be told from another. The quote with its
 * whole context must occur once; failing that, the quote itself must occur once with its context intact on one
 * side, so that writing right beside it does not lose it.
 */
export function locate(text: string, anchor: Anchor): Range | null {
  // An anchor taken from a file with Windows line endings still holds once the editor has made them plain.
  const plain = (s: string) => (text.includes('\r') ? s : s.replaceAll('\r\n', '\n'))
  const [quote, prefix, suffix] = [anchor.quote, anchor.prefix, anchor.suffix].map(plain)
  if (!quote) return null
  const range = (from: number) => ({ from, to: from + quote.length })
  const whole = occurrences(text, prefix + quote + suffix, 2)
  if (whole.length) return whole.length === 1 ? range(whole[0] + prefix.length) : null
  const bare = occurrences(text, quote, 2)
  if (bare.length !== 1) return null
  const [at] = bare
  const before = !!prefix && at >= prefix.length && text.startsWith(prefix, at - prefix.length)
  const after = !!suffix && text.startsWith(suffix, at + quote.length)
  return before || after ? range(at) : null
}

/** The one replacement that turns `before` into `after`. */
export function editBetween(before: string, after: string): Edit {
  const shorter = Math.min(before.length, after.length)
  let head = 0
  while (head < shorter && before[head] === after[head]) head++
  let tail = 0
  while (tail < shorter - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  return { from: head, to: before.length - tail, insert: after.slice(head, after.length - tail) }
}

/** `text` with edits made; they are in text order and do not overlap, and their positions are those in `text`. */
export function applyEdits(text: string, edits: readonly Edit[]): string {
  let out = ''
  let done = 0
  for (const { from, to, insert } of edits) {
    out += text.slice(done, from) + insert
    done = to
  }
  return out + text.slice(done)
}

/** Whether the quote stands close enough to an edit for the edit to have changed its context. */
const isBeside = (text: string, edit: Edit, { quote, prefix, suffix }: Anchor) =>
  text
    .slice(Math.max(0, edit.from - quote.length - suffix.length), edit.to + quote.length + prefix.length)
    .includes(quote)

/**
 * The anchor of a passage after `edits` turned `before` into `after`, when they changed what is around it but
 * not what it says. Undefined when there is nothing to renew: the edits were elsewhere, or touched the passage
 * itself, or it was not found.
 */
export function followEdits(before: string, after: string, edits: readonly Edit[], anchor: Anchor) {
  // Asked on every keystroke for every suggestion, so the whole text is searched only for those nearby.
  if (!edits.some((e) => isBeside(before, e, anchor))) return undefined
  const range = locate(before, anchor)
  if (!range || edits.some((e) => e.from < range.to && e.to > range.from)) return undefined
  let shift = 0
  for (const e of edits) if (e.to <= range.from) shift += e.insert.length - (e.to - e.from)
  return anchorAt(after, { from: range.from + shift, to: range.to + shift })
}
