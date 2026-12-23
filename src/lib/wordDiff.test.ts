import { describe, expect, it } from 'vitest'
import { abridge, compareWords, type Part } from './wordDiff'

/** The change in short: [-taken out-] and {+put in+}. */
const show = (parts: Part[] | null) =>
  parts?.map(({ kind, text }) => (kind === 'same' ? text : kind === 'del' ? `[-${text}-]` : `{+${text}+}`)).join('') ??
  null

/** Either text rebuilt from the parts. */
const side = (parts: Part[], without: Part['kind']) =>
  parts
    .filter((p) => p.kind !== without)
    .map((p) => p.text)
    .join('')

const PARAGRAPH =
  'The ash came down like snow on the square, and Sefa stood at the well with an empty bucket, waiting for ' +
  'someone to tell her what had burned in the night and whether it mattered to anyone but her.'

describe('compareWords', () => {
  it('marks only the word that changed', () => {
    expect(show(compareWords('The ash came down like snow', 'The ash fell like snow'))).toBe(
      'The ash [-came down-]{+fell+} like snow',
    )
    expect(show(compareWords('with an empty bucket today', 'with an empty pail today'))).toBe(
      'with an empty [-bucket-]{+pail+} today',
    )
  })

  it.each([
    ['a comma added', 'Then she left the house', 'Then, she left the house', 'Then{+,+} she left the house'],
    ['a double space removed', 'She left  the house', 'She left the house', 'She left [- -]the house'],
    ['a full stop changed', 'She left the house.', 'She left the house!', 'She left the house[-.-]{+!+}'],
    ['a paragraph break', 'He ran. She stayed.', 'He ran.\n\nShe stayed.', 'He ran.[- -]{+\n\n+}She stayed.'],
    ['an apostrophe', 'Its the only one left', 'It’s the only one left', '[-Its-]{+It’s+} the only one left'],
    ['text at the start', 'she left the house', 'Then she left the house', '{+Then +}she left the house'],
    ['text at the end', 'she left the house', 'she left the house at dawn', 'she left the house{+ at dawn+}'],
  ])('keeps %s visible', (_what, before, after, shown) => {
    expect(show(compareWords(before, after))).toBe(shown)
  })

  it('finds several small fixes in a long passage', () => {
    const after = PARAGRAPH.replace('came down like', 'fell like').replace('an empty bucket', 'an empty pail')
    expect(show(compareWords(PARAGRAPH, after))).toBe(
      PARAGRAPH.replace('came down', '[-came down-]{+fell+}').replace('bucket', '[-bucket-]{+pail+}'),
    )
  })

  it('gives up on a true rewrite, a cut and a replaced word', () => {
    expect(compareWords(PARAGRAPH, 'Nothing moved in the square but the grey, and the girl who watched it.')).toBeNull()
    expect(compareWords(PARAGRAPH, '')).toBeNull()
    expect(compareWords('teh', 'the')).toBeNull()
  })

  it('loses no character of either text', () => {
    const words = ['ash', 'well', ' ', '  ', ',', '.', '\n\n', 'Sefa’s', '“', '”', '😀', '漢字']
    let seed = 7
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const passage = () => Array.from({ length: random(30) }, () => words[random(words.length)]).join('')
    for (let i = 0; i < 500; i++) {
      const before = passage()
      const at = random(before.length + 1)
      const after = random(2) ? passage() : before.slice(0, at) + passage() + before.slice(at + random(8))
      const parts = compareWords(before, after)
      if (!parts) continue
      expect(side(parts, 'ins')).toBe(before)
      expect(side(parts, 'del')).toBe(after)
    }
  })

  it('stays quick on a rewrite of twenty thousand characters', () => {
    const long = PARAGRAPH.repeat(110)
    const started = performance.now()
    expect(compareWords(long, long.split(' ').toReversed().join(' '))).toBeNull()
    expect(compareWords(long, long.replaceAll('snow', 'sleet'))).not.toBeNull()
    expect(performance.now() - started).toBeLessThan(1000)
  })
})

describe('abridge', () => {
  it('keeps a few words either side of each change', () => {
    const after = PARAGRAPH.replace('an empty bucket', 'an empty pail')
    expect(show(abridge(compareWords(PARAGRAPH, after)!))).toBe(
      '… well with an empty [-bucket-]{+pail+}, waiting for someone to …',
    )
  })

  it('shortens the stretch between two changes from both ends', () => {
    const after = PARAGRAPH.replace('ash', 'soot').replace('but her', 'but me')
    expect(show(abridge(compareWords(PARAGRAPH, after)!, 2))).toBe(
      'The [-ash-]{+soot+} came down … anyone but [-her-]{+me+}.',
    )
  })

  it('leaves short stretches whole', () => {
    const parts = compareWords('one two three four five old', 'one two three four five new')!
    expect(abridge(parts)).toEqual(parts)
  })
})
