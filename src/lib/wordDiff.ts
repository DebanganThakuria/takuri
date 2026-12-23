// What a suggestion changes, word by word, so that a small fix in a long passage reads as a small fix.

/** A stretch of text: left as it was, taken out, or put in. */
export interface Part {
  kind: 'same' | 'del' | 'ins'
  text: string
}

/** Words (with their apostrophes), runs of space, and every other character on its own, so no change is lost. */
const TOKEN = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*|\s+|[\s\S]/gu
/** The most words and marks that may differ before the two are not worth comparing. */
const MAX_CHANGES = 1200
/** The share of the text that must survive for a comparison to read better than both texts in full. */
const MIN_COMMON = 0.6

/** Whether the best way to diagonal `k` in round `d` comes by putting a token in, rather than taking one out. */
const down = (row: Int32Array, centre: number, k: number, d: number) =>
  k === -d || (k !== d && row[centre + k - 1] < row[centre + k + 1])

/**
 * The shortest way from `a` to `b` (Myers' algorithm), token by token, or null when it takes more than
 * MAX_CHANGES, which bounds the time and memory spent.
 */
function shortestEdit(a: string[], b: string[]): Part[] | null {
  // v[k] is how far along `a` the best path on diagonal k has come; trace keeps v as each round found it.
  const max = Math.min(a.length + b.length, MAX_CHANGES)
  const v = new Int32Array(2 * max + 3)
  const mid = max + 1
  const trace: Int32Array[] = []
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(mid - d, mid + d + 1))
    for (let k = -d; k <= d; k += 2) {
      let x = down(v, mid, k, d) ? v[mid + k + 1] : v[mid + k - 1] + 1
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++
      v[mid + k] = x
      if (x !== a.length || x - k !== b.length) continue
      // Walk back from the end, one change and the matches after it at a time.
      const parts: Part[] = []
      let endX = a.length
      let endY = b.length
      for (let round = d; round > 0; round--) {
        const row = trace[round]
        const diagonal = endX - endY
        const added = down(row, round, diagonal, round)
        const from = added ? diagonal + 1 : diagonal - 1
        const fromX = row[round + from]
        const afterChange = added ? fromX : fromX + 1
        while (endX > afterChange) {
          parts.push({ kind: 'same', text: a[--endX] })
          endY--
        }
        parts.push(added ? { kind: 'ins', text: b[fromX - from] } : { kind: 'del', text: a[fromX] })
        endX = fromX
        endY = fromX - from
      }
      while (endX > 0) parts.push({ kind: 'same', text: a[--endX] })
      return parts.toReversed()
    }
  }
  return null
}

/**
 * Gathers the tokens into stretches, each run of changes as what left and then what came. Space between two
 * changes joins them, so that "quick brown" becoming "slow red" reads as one change.
 */
function gather(tokens: Part[]): Part[] {
  const parts: Part[] = []
  let gone = ''
  let came = ''
  const push = (kind: Part['kind'], text: string) => {
    const last = parts.at(-1)
    if (!text) return
    if (kind === 'same' && last?.kind === 'same') last.text += text
    else parts.push({ kind, text })
  }
  const flush = () => {
    // Space that both ends share did not change: two spaces becoming one is one space taken out.
    let from = 0
    while (from < gone.length && /\s/.test(gone[from]) && gone[from] === came[from]) from++
    let to = 0
    while (to < gone.length - from && to < came.length - from && /\s/.test(gone.at(-1 - to)!)) {
      if (gone.at(-1 - to) !== came.at(-1 - to)) break
      to++
    }
    push('same', gone.slice(0, from))
    push('del', gone.slice(from, gone.length - to))
    push('ins', came.slice(from, came.length - to))
    push('same', gone.slice(gone.length - to))
    gone = came = ''
  }
  for (const [i, { kind, text }] of tokens.entries()) {
    const joins = (gone || came) && !text.trim() && tokens[i + 1] && tokens[i + 1].kind !== 'same'
    if (kind === 'del') gone += text
    else if (kind === 'ins') came += text
    else if (joins) {
      gone += text
      came += text
    } else {
      flush()
      push(kind, text)
    }
  }
  flush()
  return parts
}

const weight = (tokens: string[]) => tokens.reduce((n, t) => n + (t.trim() ? t.length : 0), 0)

const kept = (text: string): Part => ({ kind: 'same', text })

/**
 * How `before` became `after`, or null when so little is left of it that the two are better read whole, as
 * with a true rewrite.
 */
export function compareWords(before: string, after: string): Part[] | null {
  const a = before.match(TOKEN) ?? []
  const b = after.match(TOKEN) ?? []
  const shorter = Math.min(a.length, b.length)
  let head = 0
  while (head < shorter && a[head] === b[head]) head++
  let tail = 0
  while (tail < shorter - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const middle = shortestEdit(a.slice(head, a.length - tail), b.slice(head, b.length - tail))
  if (!middle) return null
  const tokens = [...a.slice(0, head).map(kept), ...middle, ...a.slice(a.length - tail).map(kept)]
  const common = weight(tokens.filter((t) => t.kind === 'same').map((t) => t.text))
  return 2 * common < MIN_COMMON * (weight(a) + weight(b)) ? null : gather(tokens)
}

/** The unchanged stretches cut down to `keep` words beside each change, with an ellipsis for the rest. */
export function abridge(parts: Part[], keep = 4): Part[] {
  return parts.map((part, i) => {
    if (part.kind !== 'same') return part
    const words = [...part.text.matchAll(TOKEN)].filter((m) => /[\p{L}\p{N}]/u.test(m[0]))
    const before = i > 0 ? keep : 0
    const after = i < parts.length - 1 ? keep : 0
    // Leaving out a word or two would save no room.
    if (words.length <= before + after + 2) return part
    const last = words[before - 1]
    const head = before ? `${part.text.slice(0, last.index + last[0].length)} ` : ''
    const tail = after ? ` ${part.text.slice(words[words.length - after].index)}` : ''
    return { kind: 'same', text: `${head}…${tail}` }
  })
}
