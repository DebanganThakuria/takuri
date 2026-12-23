import { describe, expect, it } from 'vitest'
import { anchorAt, applyEdits, editBetween, followEdits, locate, occurrences, type Edit } from './anchor'

/** The anchor of the `n`th `quote` in `text`. */
const anchorOf = (text: string, quote: string, n = 0) => {
  const from = occurrences(text, quote)[n]
  return anchorAt(text, { from, to: from + quote.length })
}

const long = (word: string) => `${word} and the lanterns burned low over the square while nobody spoke. `

describe('locate', () => {
  const text = `${long('Dusk')}She said no.\n\n${long('Dawn')}She said no.\n\n${long('Noon')}The end.`

  it('finds a passage, and tells repeats apart by what is around them', () => {
    expect(locate(text, anchorOf(text, 'The end.'))).toEqual({ from: text.indexOf('The end.'), to: text.length })
    const second = occurrences(text, 'She said no.')[1]
    expect(locate(text, anchorOf(text, 'She said no.', 1))).toEqual({ from: second, to: second + 12 })
  })

  it('grows the context until the passage is the only one', () => {
    const refrain = `${'x'.repeat(30)}${'the same line again and again. '.repeat(8)}end`
    const range = locate(refrain, anchorOf(refrain, 'line', 4))
    expect(range).toEqual({ from: occurrences(refrain, 'line')[4], to: occurrences(refrain, 'line')[4] + 4 })
  })

  it('keeps a passage through writing elsewhere or right on one side of it', () => {
    const anchor = anchorOf(text, 'She said no.', 1)
    const at = (body: string) => locate(body, anchor)
    expect(at(`Before. ${text} After.`)!.from).toBe(occurrences(text, 'She said no.')[1] + 8)
    const unique = anchorOf(text, 'Dawn')
    expect(locate(text.replace('Dawn', 'At Dawn'), unique)).not.toBeNull()
    expect(locate(text.replace('Dawn', 'Dawn, grey,'), unique)).not.toBeNull()
    expect(locate(text.replace('Dawn', 'At Dawn, grey,'), unique)).toBeNull()
  })

  it('gives up when the passage changed, moved away from all it stood by, or could be two', () => {
    const anchor = anchorOf(text, 'She said no.', 1)
    expect(locate(text.replace(/She said no\./g, 'She said yes.'), anchor)).toBeNull()
    expect(locate(text + text, anchor)).toBeNull()
    expect(locate(`${long('Else')}The end`, anchorOf(text, 'The end.'))).toBeNull()
    expect(locate('Now only: The end. Alone.', anchorOf(text, 'The end.'))).toBeNull()
    expect(locate('one two one', { quote: 'one', prefix: '', suffix: '' })).toBeNull()
    expect(locate('two', { quote: '', prefix: '', suffix: '' })).toBeNull()
  })

  it('takes curly and straight quotes, and composed and decomposed letters, as different text', () => {
    expect(locate('He said “go”.', { quote: '"go"', prefix: '', suffix: '' })).toBeNull()
    expect(locate('It’s late', { quote: "It's", prefix: '', suffix: '' })).toBeNull()
    expect(locate('café', { quote: 'cafe\u0301', prefix: '', suffix: '' })).toBeNull()
  })

  it('never cuts a character in half', () => {
    const emoji = `${'🔥'.repeat(30)}ash${'🌙'.repeat(30)}`
    for (const shift of ['', 'a']) {
      const { prefix, suffix } = anchorOf(shift + emoji + shift, 'ash')
      expect(() => encodeURIComponent(prefix + suffix)).not.toThrow()
    }
  })

  it('holds a passage with Windows line endings once they are made plain', () => {
    const windows = 'One line.\r\nAnd another.\r\nThe last.'
    const anchor = anchorOf(windows, 'another.\r\nThe')
    expect(locate(windows.replaceAll('\r\n', '\n'), anchor)).toEqual({ from: 14, to: 26 })
  })
})

describe('edits', () => {
  it('finds the one replacement between two texts and makes it', () => {
    for (const [a, b] of [
      ['abc', 'abxc'],
      ['abc', 'ac'],
      ['aaa', 'aaaa'],
      ['', 'new'],
      ['same', 'same'],
      ['start middle end', 'start end'],
    ])
      expect(applyEdits(a, [editBetween(a, b)])).toBe(b)
  })

  it('moves an anchor along with writing around it, and leaves it when the passage changes', () => {
    const text = 'Alpha beta gamma.'
    const anchor = anchorOf(text, 'beta')
    const after = 'So: Alpha, beta! gamma.'
    const edits: Edit[] = [
      { from: 0, to: 0, insert: 'So: ' },
      { from: 5, to: 6, insert: ', ' },
      { from: 10, to: 11, insert: '! ' },
    ]
    expect(applyEdits(text, edits)).toBe(after)
    expect(followEdits(text, after, edits, anchor)).toEqual({
      quote: 'beta',
      prefix: 'So: Alpha, ',
      suffix: '! gamma.',
    })
    expect(followEdits(text, 'Alpha bet gamma.', [editBetween(text, 'Alpha bet gamma.')], anchor)).toBeUndefined()
    expect(followEdits('nothing', 'here', [], anchor)).toBeUndefined()
  })
})

/** A small seeded random source, so a failure replays from its seed. */
function random(seed: number) {
  let state = seed
  const next = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return (state >>> 8) % n
  }
  const pick = <T>(items: readonly T[]) => items[next(items.length)]
  const words = ['ash', 'the', 'she', 'said', 'no', '“go”', '"go"', 'it’s', "it's", '🔥', 'é', '.', ' ', '\n\n', 'a']
  return { next, pick, text: (max: number) => Array.from({ length: 1 + next(max) }, () => pick(words)).join(' ') }
}

describe('anchoring under random edits', () => {
  it('accepts only ever the quoted text, where it was, however the text is written around it', () => {
    let accepted = 0
    let lost = 0
    for (let seed = 1; seed <= 600; seed++) {
      const r = random(seed)
      let text = r.text(120)
      // Each anchor with where its passage really is, while no edit has touched it.
      const open = Array.from({ length: 6 }, () => {
        const points = [...text].reduce<number[]>((at, c) => [...at, at.at(-1)! + c.length], [0])
        const i = r.next(points.length - 1)
        const from = points[i]
        const to = points[Math.min(points.length - 1, i + 1 + r.next(12))]
        return { anchor: anchorAt(text, { from, to }), truth: from as number | undefined, alive: true }
      })
      const change = (edits: Edit[]) => {
        const after = applyEdits(text, edits)
        for (const s of open) {
          s.anchor = followEdits(text, after, edits, s.anchor) ?? s.anchor
          for (const e of edits) {
            if (s.truth === undefined) break
            if (e.from < s.truth + s.anchor.quote.length && e.to > s.truth) s.truth = undefined
            else if (e.to <= s.truth) s.truth += e.insert.length - (e.to - e.from)
          }
        }
        text = after
      }
      for (let step = 0; step < 40; step++) {
        if (r.next(4)) {
          // Writing: a replacement, an insertion or a cut somewhere.
          const from = r.next(text.length + 1)
          const to = r.next(3) ? from : Math.min(text.length, from + r.next(10))
          change([{ from, to, insert: r.next(5) ? r.text(4) : '' }])
          continue
        }
        const s = r.pick(open)
        if (!s.alive) continue
        const range = locate(text, s.anchor)
        if (!range) {
          lost++
          continue
        }
        const where = `seed ${seed}, step ${step}`
        expect(text.slice(range.from, range.to), where).toBe(s.anchor.quote)
        if (s.truth !== undefined) expect(range.from, where).toBe(s.truth)
        const insert = r.text(3)
        const expected = text.slice(0, range.from) + insert + text.slice(range.to)
        s.alive = false
        change([{ ...range, insert }])
        expect(text, where).toBe(expected)
        accepted++
      }
    }
    // The run means something only if it did both often.
    expect(accepted).toBeGreaterThan(1000)
    expect(lost).toBeGreaterThan(100)
  })
})
