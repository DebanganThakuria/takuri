import { beforeEach, describe, expect, it } from 'vitest'
import { call, chapter, change, entry, openSample, project, readRefusal, refusal } from '../../../test/assistant'
import { useStore } from '../../store'

beforeEach(() => void openSample())

const board = () => project().boards[0]

describe('get_board', () => {
  it('lists boards, then one board with its cards and threads', async () => {
    const { boards } = await call<any>('get_board')
    expect(boards).toEqual([{ boardId: board().id, name: 'Who wants what', cards: 7, threads: 8 }])
    const data = await call<any>('get_board', { boardId: board().id })
    expect(data.cards[0]).toMatchObject({ type: 'entity', title: 'Sefa Marrow' })
    expect(data.threads).toHaveLength(8)
    expect(await readRefusal('get_board', { boardId: 'x' })).toContain('no board')
  })
})

describe('save_board', () => {
  it('creates a board with cards tied by their keys', async () => {
    const made = await change<any>('save_board', {
      name: 'Flight',
      cards: [
        { key: 'a', type: 'entity', refId: entry('Sefa Marrow').id },
        { key: 'b', type: 'chapter', refId: chapter('Saltmere').id, color: '#000000' },
        { key: 'c', type: 'event', refId: project().events[0].id },
        { key: 'd', type: 'note', text: 'Why?', x: 10.4, y: 20.6 },
        { type: 'note', text: 'Second row' },
      ],
      threads: [{ from: 'a', to: 'b', label: 'flees to', style: 'dashed' }],
    })
    const b = project().boards.find((x) => x.id === made.boardId)!
    expect(b.cards.map((c) => c.id)).toEqual(made.cardIds)
    expect(b.cards[3]).toMatchObject({ x: 10, y: 21, text: 'Why?' })
    expect(b.cards[4]).toMatchObject({ x: 0, y: 160 })
    expect(b.threads).toEqual([
      expect.objectContaining({ from: made.cardIds[0], to: made.cardIds[1], label: 'flees to', style: 'dashed' }),
    ])
    expect(made.threadIds).toEqual([b.threads[0].id])
  })

  it('changes cards and threads already there', async () => {
    const note = board().cards.find((c) => c.ref.type === 'note')!
    const card = board().cards[0]
    const thread = board().threads[0]
    await change('save_board', {
      boardId: board().id,
      name: 'Wants',
      cards: [
        { cardId: note.id, text: 'Changed', x: 1, y: 2 },
        { cardId: card.id, text: 'ignored on a pinned card', color: '#111111' },
      ],
      threads: [{ threadId: thread.id, label: 'teaches' }],
    })
    expect(board().name).toBe('Wants')
    expect(board().cards.find((c) => c.id === note.id)).toMatchObject({ text: 'Changed', x: 1, y: 2 })
    expect(board().cards[0]).toMatchObject({ color: '#111111' })
    expect(board().cards[0].text).toBeUndefined()
    expect(board().threads[0]).toMatchObject({ label: 'teaches', from: thread.from, to: thread.to })
  })

  it('refuses cards that pin nothing real, or what is pinned already', async () => {
    const boardId = board().id
    const bad = async (card: object) => refusal('save_board', { boardId, cards: [card] })
    expect(await bad({})).toContain('needs a type')
    expect(await bad({ type: 'note' })).toContain('needs text')
    expect(await bad({ type: 'note', text: 'a', refId: 'x' })).toContain('takes no refId')
    expect(await bad({ type: 'entity' })).toContain('needs the refId')
    expect(await bad({ type: 'entity', refId: 'x' })).toContain('no codex entry')
    expect(await bad({ type: 'chapter', refId: 'x' })).toContain('no chapter')
    expect(await bad({ type: 'event', refId: 'x' })).toContain('no timeline event')
    expect(await bad({ type: 'entity', refId: entry('Sefa Marrow').id })).toContain('already on this board')
    expect(await bad({ cardId: 'x' })).toContain('no card on this board')
    expect(await bad({ cardId: board().cards[0].id, type: 'note' })).toContain('cannot change what it pins')
  })

  it('refuses threads that tie nothing', async () => {
    const boardId = board().id
    const from = board().cards[0].id
    const bad = async (thread: object) => refusal('save_board', { boardId, threads: [thread] })
    expect(await bad({ from })).toContain('needs both')
    expect(await bad({ from, to: 'x' })).toContain('no card "x"')
    expect(await bad({ from, to: from })).toContain('two different cards')
    expect(await bad({ threadId: 'x' })).toContain('no thread')
    expect(await refusal('save_board', {})).toContain('needs a name')
  })

  it('can be reverted', async () => {
    const before = board()
    await change('save_board', { boardId: before.id, cards: [{ type: 'note', text: 'x' }] })
    useStore.getState().revertAssistant(useStore.getState().activity[0].id)
    expect(board()).toEqual(before)
  })
})
