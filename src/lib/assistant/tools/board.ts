// The boards: cards that pin entries, chapters, events or notes, and the threads between them.

import type { Draft } from 'immer'
import { newBoard } from '../../actions'
import { cardTitle } from '../../model'
import type { Board, BoardCard, Project, Thread } from '../../types'
import { SWATCHES, uid } from '../../util'
import { page } from '../page'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'

const CARDS_PER_PAGE = 100

/** Where cards without a position go: rows of four under what is there. */
const COLUMNS = 4
const CARD_SPACING = { x: 260, y: 160 }

const findBoard = (p: Project, id: string) => find(p.boards, id, 'board', 'get_board')

function getBoard({ boardId, cursor }: { boardId?: string; cursor?: string }, p: Project) {
  if (!boardId) {
    return {
      boards: p.boards.map((b) => ({
        boardId: b.id,
        name: b.name,
        cards: b.cards.length,
        threads: b.threads.length,
      })),
    }
  }
  const board = findBoard(p, boardId)
  const { items, ...rest } = page(board.cards, cursor, CARDS_PER_PAGE)
  const onPage = new Set(items.map((c) => c.id))
  return {
    boardId: board.id,
    name: board.name,
    cards: items.map((c) => ({
      cardId: c.id,
      type: c.ref.type,
      refId: c.ref.id,
      title: cardTitle(p, c),
      x: c.x,
      y: c.y,
    })),
    // Each thread comes with the page of the card it starts at.
    threads: board.threads
      .filter((t) => onPage.has(t.from))
      .map(({ id, from, to, label, style }) => ({ threadId: id, from, to, label, style })),
    ...rest,
  }
}

interface CardInput {
  cardId?: string
  key?: string
  type?: BoardCard['ref']['type']
  refId?: string
  text?: string
  x?: number
  y?: number
  color?: string
}

interface ThreadInput {
  threadId?: string
  from?: string
  to?: string
  label?: string
  style?: Thread['style']
  color?: string
}

interface BoardInput {
  boardId?: string
  name?: string
  cards?: CardInput[]
  threads?: ThreadInput[]
}

/** What a new card pins, checked: it exists and is not on the board already. */
function cardRef(p: Project, { type, refId, text }: CardInput, pinned: Set<string>): BoardCard['ref'] {
  if (!type) throw new ToolError('A new card needs a type: entity, chapter, event or note.')
  if (type === 'note') {
    if (refId || !text) throw new ToolError('A note card needs text and takes no refId.')
    return { type }
  }
  if (!refId) throw new ToolError(`A ${type} card needs the refId of the ${type} it pins.`)
  if (type === 'entity') find(p.entities, refId, 'codex entry', 'list_entries')
  else if (type === 'chapter') find(p.chapters, refId, 'chapter', 'list_chapters')
  else find(p.events, refId, 'timeline event', 'get_timeline')
  if (pinned.has(refId)) throw new ToolError(`"${refId}" is already on this board. Use its card (see get_board).`)
  pinned.add(refId)
  return { type, id: refId }
}

/**
 * The cards as they will be: every new one with its id, position and ref, every old one checked. `keys` maps the
 * caller's names for new cards to their ids.
 */
function planCards(p: Project, board: Board, cards: CardInput[]) {
  const pinned = new Set(board.cards.flatMap((c) => c.ref.id ?? []))
  const top = board.cards.length ? Math.max(...board.cards.map((c) => c.y)) + CARD_SPACING.y : 0
  const keys = new Map<string, string>()
  const added: BoardCard[] = []
  const changed: CardInput[] = []
  for (const card of cards) {
    if (card.cardId) {
      find(board.cards, card.cardId, 'card on this board', 'get_board')
      if (card.type || card.refId) throw new ToolError('A card cannot change what it pins; add another card.')
      changed.push(card)
      continue
    }
    const ref = cardRef(p, card, pinned)
    const i = added.length
    const id = uid('card')
    if (card.key) keys.set(card.key, id)
    added.push({
      id,
      ref,
      x: Math.round(card.x ?? (i % COLUMNS) * CARD_SPACING.x),
      y: Math.round(card.y ?? top + Math.floor(i / COLUMNS) * CARD_SPACING.y),
      ...(card.text && ref.type === 'note' ? { text: card.text } : {}),
      ...(card.color ? { color: card.color } : {}),
    })
  }
  return { added, changed, keys }
}

/** The threads with their ends turned into card ids and checked. */
function planThreads(board: Board, threads: ThreadInput[], added: BoardCard[], keys: Map<string, string>) {
  const cards = new Set([...board.cards, ...added].map((c) => c.id))
  const end = (value: string | undefined) => {
    if (value === undefined) return undefined
    const id = keys.get(value) ?? value
    if (!cards.has(id))
      throw new ToolError(`There is no card "${value}" on this board. Use a card id or a key from this call.`)
    return id
  }
  return threads.map((t) => {
    const old = t.threadId ? find(board.threads, t.threadId, 'thread on this board', 'get_board') : undefined
    const from = end(t.from) ?? old?.from
    const to = end(t.to) ?? old?.to
    if (!from || !to) throw new ToolError('A new thread needs both from and to.')
    if (from === to) throw new ToolError('A thread ties two different cards.')
    return { ...t, from, to }
  })
}

function writeBoard(board: Draft<Board>, added: BoardCard[], changed: CardInput[], threads: ThreadInput[]) {
  board.cards.push(...added)
  for (const { cardId, text, x, y, color } of changed) {
    const card = board.cards.find((c) => c.id === cardId)!
    assignGiven<BoardCard>(card, {
      text: card.ref.type === 'note' ? text : undefined,
      x: x === undefined ? undefined : Math.round(x),
      y: y === undefined ? undefined : Math.round(y),
      color,
    })
  }
  return threads.map(({ threadId, ...patch }) => {
    let thread = board.threads.find((t) => t.id === threadId)
    if (!thread) {
      thread = { id: uid('th'), from: '', to: '', label: '', color: SWATCHES[0], style: 'solid' }
      board.threads.push(thread)
    }
    assignGiven<Thread>(thread, patch)
    return thread.id
  })
}

function saveBoard({ boardId, name, cards = [], threads = [] }: BoardInput, p: Project) {
  const old = boardId ? findBoard(p, boardId) : undefined
  if (!old && !name) throw new ToolError('A new board needs a name.')
  const board = old ?? newBoard(name!)
  const { added, changed: edits, keys } = planCards(p, board, cards)
  const ties = planThreads(board, threads, added, keys)
  let threadIds: string[] = []
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the board ${name ?? board.name}`, (d) => {
    if (!old) d.boards.push(board)
    const draft = d.boards.find((b) => b.id === board.id)!
    assignGiven<Board>(draft, { name })
    threadIds = writeBoard(draft, added, edits, ties)
  })
  return { boardId: board.id, cardIds: added.map((c) => c.id), threadIds, changed }
}

/** The handlers of the board tools. */
export const boardTools = {
  get_board: getBoard,
  save_board: saveBoard,
} satisfies Record<string, Handler>
