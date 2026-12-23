import { beforeEach, describe, expect, it } from 'vitest'
import { blankProject, followReview, reviewChapter, setChapterBody } from './actions'
import { anchorAt, applyEdits, occurrences } from './anchor'
import { wordsOf } from './cache'
import { newChapter } from './model'
import { useStore } from './store'
import { placed, planAccept, planReject, withoutSuggestions } from './suggestions'
import type { Chapter, Suggestion } from './types'

const S = () => useStore.getState()
const chapter = () => S().project!.chapters[0]

const BODY = 'Teh ash fell. She said “no”.\n\nThe night was long and very dark indeed.'

/** A suggestion about the `n`th `quote` of `body`. */
function suggestion(id: string, kind: Suggestion['kind'], quote: string, text: string, body = BODY, n = 0): Suggestion {
  const from = quote ? occurrences(body, quote)[n] : 0
  const anchor = quote ? anchorAt(body, { from, to: from + quote.length }) : { quote, prefix: '', suffix: '' }
  return { id, kind, ...anchor, text, reason: 'Because.', at: 0 }
}

const open = (suggestions: Suggestion[], extra: Partial<Chapter> = {}) => {
  const project = blankProject('T')
  project.chapters = [{ ...newChapter(project.volumes[0].id, 0, 'Dusk'), body: BODY, suggestions, ...extra }]
  useStore.setState({ project, past: [], future: [], activity: [], lastTag: null, toasts: [] })
}

const typo = () => suggestion('typo', 'fix', 'Teh', 'The')
const dark = () => suggestion('dark', 'rewrite', 'very dark indeed', 'black')
const note = () => suggestion('note', 'note', 'She said “no”.', 'Why?')
const title = () => ({ ...suggestion('title', 'title', '', 'Nightfall'), quote: 'Dusk' })
const statuses = () => placed(chapter()).map((p) => [p.suggestion.id, p.outdated])

/** Accepts as the app does without an editor open. */
function accept(ids: string[], replacement?: string, snapshot?: string) {
  const { edits, resolution } = planAccept(chapter(), ids, replacement)
  const body = applyEdits(chapter().body, edits)
  reviewChapter(chapter().id, { body, edits, resolved: resolution, snapshot })
  return resolution
}

beforeEach(() => open([dark(), note(), typo(), title()]))

describe('where suggestions stand', () => {
  it('lists those on the chapter, then those in the text in order, then the outdated', () => {
    expect(statuses()).toEqual([
      ['title', false],
      ['typo', false],
      ['note', false],
      ['dark', false],
    ])
    setChapterBody(chapter().id, BODY.replace('Teh', 'Ten'))
    expect(statuses().at(-1)).toEqual(['typo', true])
  })

  it('knows a title or synopsis suggestion is out of date once that has changed', () => {
    S().update((d) => void (d.chapters[0].title = 'Evening'))
    expect(statuses().at(-1)).toEqual(['title', true])
    expect(planAccept(chapter(), ['title']).resolution.suggestions).toEqual([])
  })
})

describe('accepting', () => {
  it('changes exactly the quoted text, as one undo step that brings the suggestion back', () => {
    accept(['dark'])
    expect(chapter().body).toBe(BODY.replace('very dark indeed', 'black'))
    expect(chapter().suggestions.map((s) => s.id)).toEqual(['note', 'typo', 'title'])
    S().undo()
    expect(chapter().body).toBe(BODY)
    expect(statuses().map(([id]) => id)).toContain('dark')
    expect(S().past).toHaveLength(0)
    S().redo()
    expect(chapter().body).toBe(BODY.replace('very dark indeed', 'black'))
  })

  it('takes the writer’s own wording, kept as typed', () => {
    accept(['dark'], '"dark" -- and \'cold\'')
    expect(chapter().body).toContain('was long and "dark" -- and \'cold\'.')
  })

  it('accepts all fixes in one step after a snapshot, leaving rewrites and notes', () => {
    open([typo(), suggestion('long', 'fix', 'long', 'endless'), dark(), note()])
    accept(['typo', 'long', 'note'], undefined, 'Before all fixes')
    expect(chapter().body).toBe(BODY.replace('Teh', 'The').replace('long', 'endless'))
    expect(chapter().snapshots).toMatchObject([{ label: 'Before all fixes', body: BODY }])
    expect(chapter().suggestions.map((s) => s.id)).toEqual(['dark', 'note'])
    expect(S().past).toHaveLength(1)
    S().undo()
    expect([chapter().body, chapter().snapshots, chapter().suggestions.length]).toEqual([BODY, [], 4])
  })

  it('applies one of two that overlap, and the other is then out of date', () => {
    open([suggestion('a', 'fix', 'very dark', 'pitch'), suggestion('b', 'fix', 'dark indeed', 'black')])
    accept(['a', 'b'])
    expect(chapter().body).toContain('long and pitch indeed.')
    expect(statuses()).toEqual([['b', true]])
  })

  it('keeps neighbours in place though their context changed', () => {
    const body = 'aa aa aa. bb aa cc.'
    open([suggestion('1', 'fix', 'aa', 'x', body, 1), suggestion('2', 'fix', 'aa', 'y', body, 2)], { body })
    accept(['1'])
    expect(statuses()).toEqual([['2', false]])
    accept(['2'])
    expect(chapter().body).toBe('aa x y. bb aa cc.')
  })

  it('sets a title and nothing in the text', () => {
    accept(['title'])
    expect([chapter().title, chapter().body]).toEqual(['Nightfall', BODY])
    S().undo()
    expect(chapter().title).toBe('Dusk')
  })

  it('does not count accepted words as written today', () => {
    open([suggestion('a', 'fix', 'long', 'very very very long')])
    accept(['a'])
    expect(wordsOf(chapter())).toBeGreaterThan(0)
    expect(S().project!.writingLog).toEqual({})
  })
})

describe('rejecting', () => {
  it('removes without touching the text, and can be undone', () => {
    reviewChapter(chapter().id, { body: chapter().body, resolved: planReject(chapter(), ['typo', 'note']) })
    expect([chapter().body, chapter().suggestions.length]).toEqual([BODY, 2])
    S().undo()
    expect(chapter().suggestions).toHaveLength(4)
  })
})

describe('writing around suggestions', () => {
  it('keeps them attached while the writer types right beside them', () => {
    const id = chapter().id
    setChapterBody(id, BODY.replace('very dark indeed.', 'very, very dark indeed!'))
    expect(statuses().at(-1)).toEqual(['dark', true])
    open([dark()])
    let body = BODY
    for (const [from, to] of [
      ['and very', 'and, oh, very'],
      ['indeed.', 'indeed, she thought.'],
      ['and, oh, very', 'yet very'],
    ]) {
      body = body.replace(from, to)
      setChapterBody(chapter().id, body)
    }
    expect(statuses()).toEqual([['dark', false]])
    accept(['dark'])
    expect(chapter().body).toBe(body.replace('very dark indeed', 'black'))
  })
})

describe('the editor’s own undo and redo', () => {
  it('undoes and redoes the writer’s step when it is the same one', () => {
    const resolution = accept(['dark'])
    followReview(chapter().id, { body: BODY, restored: resolution })
    expect([chapter().body, S().past.length, S().future.length]).toEqual([BODY, 0, 1])
    followReview(chapter().id, { body: BODY.replace('very dark indeed', 'black'), resolved: resolution })
    expect([S().past.length, S().future.length]).toEqual([1, 0])
    expect(chapter().suggestions).toHaveLength(3)
  })

  it('makes a step of its own when the writer has done more since', () => {
    const resolution = accept(['dark'])
    S().update((d) => void (d.title = 'Else'))
    followReview(chapter().id, { body: BODY, restored: resolution })
    expect([chapter().body, chapter().suggestions.length, S().past.length]).toEqual([BODY, 4, 3])
    expect(S().project!.title).toBe('Else')
  })
})

describe('the assistant’s batch', () => {
  it('is taken back without touching what was accepted', () => {
    open([])
    S().applyAssistant((d) => void d.chapters[0].suggestions.push(typo(), dark()), 'Suggested')
    accept(['typo'])
    setChapterBody(chapter().id, chapter().body.replace('long and', 'long, and'))
    const [entry] = S().activity
    expect(S().revertAssistant(entry.id)).toEqual({ ok: true, conflicts: [] })
    expect(chapter().suggestions).toEqual([])
    expect(chapter().body).toBe(BODY.replace('Teh', 'The').replace('long and', 'long, and'))
  })
})

it('drops every suggestion from a story to be exported', () => {
  expect(withoutSuggestions(S().project!).chapters[0].suggestions).toEqual([])
})
