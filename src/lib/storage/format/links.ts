// Links written by name. A name does not always say which record is meant: two characters may be called John, or
// an entry may be named what another is also known as. Then the id is written beside the name, under `<key>_id`.
// The name stays as people and older versions read it, and editing it by hand still works.

import type { Entity } from '../../types'

/** Whether a record answers to a written name. */
type Answers<T> = (record: T, name: string) => boolean

/** Codex entries answer to their name and aliases, whatever the case. */
export const entryCalled: Answers<Entity> = (e, name) =>
  [e.name, ...e.aliases].some((n) => n.toLowerCase() === name.toLowerCase())
export const titled: Answers<{ title: string }> = (x, title) => x.title === title
export const named: Answers<{ name: string }> = (x, name) => x.name === name

/**
 * The record a written name stands for: the one `id` names while it still answers to the name, else the first
 * that does. Undefined when the name is missing or nothing answers.
 */
export function linked<T extends { id: string }>(
  items: readonly T[],
  name: unknown,
  id: unknown,
  answers: Answers<T>,
): T | undefined {
  if (typeof name !== 'string') return undefined
  const found = items.filter((x) => answers(x, name))
  return found.find((x) => x.id === id) ?? found[0]
}

/** The id to write beside `name`: only when more than one record answers to it. */
export function idBeside<T extends { id: string }>(
  items: readonly T[],
  target: T | undefined,
  name: string | undefined,
  answers: Answers<T>,
) {
  return target && name !== undefined && items.filter((x) => answers(x, name)).length > 1 ? target.id : undefined
}
