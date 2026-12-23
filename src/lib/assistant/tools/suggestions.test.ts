import { beforeEach, describe, expect, it } from 'vitest'
import { call, change, openSample, project, readRefusal, refusal, tileMap } from '../../../test/assistant'
import { useStore } from '../../store'
import { place } from '../../suggestions'
import { setConfirm } from '../registry'
import { DELETABLE, TOOLS } from '../schemas'

beforeEach(() => void openSample())

const first = () => project().chapters[0]

const fix = (quote: string, replacement: string, more = {}) => ({ quote, replacement, reason: 'Clearer.', ...more })

const suggest = (edits: object[], kind = 'fix') =>
  change<{ suggestionIds: string[] }>('suggest_edits', { chapterId: first().id, kind, edits })

const refused = (edits: object[], kind = 'fix') => refusal('suggest_edits', { chapterId: first().id, kind, edits })

const write = (body: string) => useStore.getState().update((d) => void (d.chapters[0].body = body))

describe('suggest_edits', () => {
  it('adds several fixes as one change that can be reverted', async () => {
    const { suggestionIds } = await suggest([fix('Dark hair.', 'Black hair.'), fix('an empty bucket', 'a pail')])
    expect(suggestionIds).toHaveLength(2)
    expect(first().suggestions.map((s) => place(first(), s).outdated)).toEqual([false, false])
    expect(useStore.getState().activity[0].summary).toBe(`Suggested 2 fixes in ${first().title}`)
    useStore.getState().revertAssistant(useStore.getState().activity[0].id)
    expect(first().suggestions).toEqual([])
  })

  it('asks for context when the quote repeats, and takes it', async () => {
    write('She ran. He sat. She ran.')
    expect(await refused([fix('She ran.', 'She fled.')])).toContain('appears 2 times')
    expect(await refused([fix('She ran.', 'She fled.', { prefix: 'He stood. ' })])).toContain('not with that prefix')
    await suggest([fix('She ran.', 'She fled.', { prefix: 'He sat. ' })])
    expect(place(first(), first().suggestions[0]).range).toEqual({ from: 17, to: 25 })
  })

  it('refuses text that is not there, to the character', async () => {
    write('He said “no”.')
    expect(await refused([fix('"no"', '"yes"')])).toContain('curly quotes')
    expect(await refused([fix('No”', 'x')])).toContain('not in the chapter')
  })

  it('refuses overlapping edits, a change that changes nothing and more than one rewrite', async () => {
    write('one two three')
    expect(await refused([fix('one two', '1 2'), fix('two three', '2 3')])).toContain('overlaps edits[0]')
    expect(await refused([fix('one', 'one')])).toContain('same as the quote')
    expect(await refused([fix('one', 'a'), fix('two', 'b')], 'rewrite')).toContain('one rewrite per call')
    write('x'.repeat(1001))
    expect(await refused([fix('x'.repeat(1001), 'y')])).toContain('make it a rewrite')
    expect(await refused([{ quote: 'x', replacement: 'y' }])).toContain('reason is required')
    await suggest([fix('x'.repeat(1001), 'y')], 'rewrite')
  })
})

describe('leave_notes', () => {
  it('leaves notes on a passage or the whole chapter', async () => {
    const chapterId = first().id
    await change('leave_notes', { chapterId, notes: [{ note: 'Slow start.' }, { note: 'Who?', quote: 'Tamsin' }] })
    expect(first().suggestions.map((s) => [s.kind, s.quote, s.text])).toEqual([
      ['note', '', 'Slow start.'],
      ['note', 'Tamsin', 'Who?'],
    ])
    const lost = { note: 'x', prefix: 'a' }
    expect(await refusal('leave_notes', { chapterId, notes: [lost] })).toContain('go with a quote')
    expect(await refusal('leave_notes', { chapterId, notes: [{ note: 'x', quote: 'zzz' }] })).toContain('notes[0]')
  })
})

describe('suggest_title_or_synopsis', () => {
  it('proposes both without setting either', async () => {
    const { id, title, synopsis } = first()
    await change('suggest_title_or_synopsis', { chapterId: id, title: 'Ashfall', synopsis: 'New.', reason: 'Tighter.' })
    expect(first()).toMatchObject({ title, synopsis })
    expect(first().suggestions).toMatchObject([
      { kind: 'title', quote: title, text: 'Ashfall' },
      { kind: 'synopsis', quote: synopsis, text: 'New.' },
    ])
    expect(await refusal('suggest_title_or_synopsis', { chapterId: id, reason: 'r' })).toContain('Give a title')
    expect(await refusal('suggest_title_or_synopsis', { chapterId: id, title, reason: 'r' })).toContain('already')
  })

  it('refuses a title of more than one line, and takes a synopsis of several', async () => {
    const chapterId = first().id
    for (const title of ['Two\nlines', 'Two\r\nlines', 'Two\u2028lines'])
      expect(await refusal('suggest_title_or_synopsis', { chapterId, title, reason: 'r' })).toContain('input.title')
    await change('suggest_title_or_synopsis', { chapterId, synopsis: 'One.\n\nTwo.', reason: 'r' })
    expect(first().suggestions).toMatchObject([{ kind: 'synopsis', text: 'One.\n\nTwo.' }])
  })
})

describe('list_suggestions and withdraw_suggestions', () => {
  it('list each with whether it still holds, and take some back', async () => {
    const { suggestionIds } = await suggest([fix('Dark hair.', 'Black hair.'), fix('an empty bucket', 'a pail')])
    write(first().body.replace('Dark hair.', 'Fair hair.'))
    const { suggestions } = await call<any>('list_suggestions', { chapterId: first().id })
    expect(suggestions.map((s: any) => s.status)).toEqual(['out_of_date', 'open'])
    expect((await call<any>('list_suggestions')).total).toBe(2)
    await change('withdraw_suggestions', { suggestionIds: [suggestionIds[0]] })
    expect(first().suggestions.map((s) => s.id)).toEqual([suggestionIds[1]])
    expect(await refusal('withdraw_suggestions', { suggestionIds })).toContain('no open suggestion')
    expect(await readRefusal('list_suggestions', { chapterId: 'x' })).toContain('no chapter')
  })
})

/** Every chapter's words. */
const prose = () => project().chapters.map((c) => [c.id, c.title, c.synopsis, c.body])

const id = (name: string) => project().entities.find((e) => e.name === name)!.id

describe('the writer’s words', () => {
  /** A call that succeeds for each changing tool, given what the story holds by now. */
  const calls: Record<string, () => Iterable<object>> = {
    save_entry: () => [
      { kind: 'lore', name: 'Embers' },
      { entryId: id('Sefa Marrow'), appendNotes: 'More.' },
    ],
    record_progress: () => [{ entryId: id('Sefa Marrow'), chapterId: first().id, note: 'Grew.' }],
    record_history: () => [{ records: [{ entryId: id('Sefa Marrow'), chapterId: first().id, placeId: '' }] }],
    save_power_system: () => [{ name: 'Ranks' }],
    create_volume: () => [{ title: 'Three' }],
    create_chapter: () => [{ title: 'Empty', status: 'outline' }],
    update_chapter: () => [{ chapterId: first().id, status: 'final', povId: '', wordGoal: 10 }],
    suggest_edits: () => [{ chapterId: first().id, kind: 'rewrite', edits: [fix(first().body.slice(0, 40), 'Gone.')] }],
    leave_notes: () => [{ chapterId: first().id, notes: [{ note: 'Hm.', quote: 'Dark hair.' }] }],
    suggest_title_or_synopsis: () => [{ chapterId: first().id, title: 'T', synopsis: 'S', reason: 'r' }],
    withdraw_suggestions: () => [{ suggestionIds: [first().suggestions[0].id] }],
    save_lane: () => [{ name: 'Row' }],
    save_event: () => [{ title: 'E', start: 1, laneId: project().lanes[0].id, chapterId: first().id }],
    save_arc: () => [{ name: 'A', beats: [{ title: 'B', chapterId: first().id }] }],
    save_plant: () => [{ title: 'P', plantedIn: first().id }],
    save_board: () => [{ name: 'B', cards: [{ type: 'chapter', refId: first().id }] }],
    save_map: () => [{ name: 'M' }],
    paint_map: () => [{ mapId: tileMap().id, cells: [{ col: 0, row: 0, terrain: 'snow' }] }],
    annotate_map: () => [{ mapId: tileMap().id, labels: [{ col: 0, row: 0, text: 'Here' }] }],
    save_journey: () => [{ mapId: tileMap().id, characterId: id('Oduya Kest') }],
    // One at a time: deleting one thing can take others with it.
    *delete_item() {
      for (const type of DELETABLE) {
        // Everything there is to delete, chapters included: only an empty one may go.
        const found = {
          entry: () => project().entities.at(-1)!.id,
          history: () => project().entities.flatMap((e) => e.history)[0]?.id,
          progress: () => project().entities.flatMap((e) => e.progression)[0]?.id,
          chapter: () => project().chapters.find((c) => !c.body && !c.synopsis)?.id,
          event: () => project().events[0]?.id,
          lane: () => project().lanes.at(-1)?.id,
          arc: () => project().arcs.at(-1)?.id,
          beat: () => project().arcs[0]?.beats[0]?.id,
          plant: () => project().plants[0]?.id,
          board: () => project().boards.at(-1)?.id,
          card: () => project().boards[0]?.cards[0]?.id,
          thread: () => project().boards[0]?.threads[0]?.id,
          map: () => project().maps.at(-1)?.id,
          journey: () => tileMap().journeys[0]?.id,
        }[type]()
        if (found) yield { type, id: found }
      }
    },
  }
  it('are left as they are by every tool that changes the story', async () => {
    setConfirm(async () => true)
    const written = prose()
    const changing = TOOLS.filter((t) => !t.readOnly).map((t) => t.name)
    // A new changing tool fails here until it is exercised too.
    expect(Object.keys(calls).toSorted()).toEqual(changing.toSorted())
    for (const [name, inputs] of Object.entries(calls))
      for (const input of inputs()) {
        await change(name, input)
        expect(prose().slice(0, written.length), name).toEqual(written)
      }
    setConfirm(null)
  })

  it('cannot be passed to a tool that does not suggest them', async () => {
    const chapterId = first().id
    for (const key of ['title', 'synopsis', 'body']) {
      expect(await refusal('update_chapter', { chapterId, status: 'final', [key]: 'x' })).toContain('not a known')
      expect(await refusal('create_chapter', { [key]: 'x', volumeId: 'nope' })).toBeTruthy()
    }
  })
})
