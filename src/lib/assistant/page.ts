// Long results come in pages: a cursor is the position the next page starts at.

import { ToolError } from './tool'

function start(cursor: string | undefined, length: number) {
  if (cursor === undefined) return 0
  const at = Number(cursor)
  if (!/^\d+$/.test(cursor) || at > length)
    throw new ToolError('That cursor is not valid. Pass the nextCursor of the previous page, or leave it out.')
  return at
}

const next = (end: number, length: number) => (end < length ? String(end) : undefined)

/** One page of a list, with the total and the cursor of the page after it. */
export function page<T>(items: readonly T[], cursor: string | undefined, size: number) {
  const from = start(cursor, items.length)
  return { items: items.slice(from, from + size), total: items.length, nextCursor: next(from + size, items.length) }
}

/** One page of a long text, with the cursor of the page after it. */
export function textPage(text: string, cursor: string | undefined, size: number) {
  const from = start(cursor, text.length)
  return { text: text.slice(from, from + size), nextCursor: next(from + size, text.length) }
}
