// What the tool handlers are built from: errors an agent can act on, lookups by id and changes to the story.

import type { Draft } from 'immer'
import { useStore } from '../store'
import type { Project } from '../types'

/** A problem with a call, worded for the agent: what is wrong and how to put it right. */
export class ToolError extends Error {}

/**
 * Runs one tool on the open story. The input has already been checked against the tool's schema. `signal`
 * aborts when whoever called no longer wants the answer.
 */
export type Handler = (input: never, project: Project, signal?: AbortSignal) => unknown

/** The refusal of a change meant for a story the writer has since closed. */
export const SWITCHED = 'The writer switched stories. Call get_story again before changing anything.'

/** The record with `id`, or an error naming what was looked for and where its ids come from. */
export function find<T extends { id: string }>(items: readonly T[], id: string, what: string, source: string): T {
  const found = items.find((x) => x.id === id)
  if (!found) throw new ToolError(`There is no ${what} with id "${id}". Take the id from ${source}.`)
  return found
}

/**
 * Changes the story as one assistant change, which the writer can revert. Returns false when nothing differed.
 * `edit` may throw a ToolError to refuse, which leaves the story as it was.
 */
export function applyChange(summary: string, edit: (d: Draft<Project>) => void) {
  return useStore.getState().applyAssistant(edit, summary) !== null
}

/** Sets the fields of `target` that `patch` gives a value for. */
export function assignGiven<T extends object>(target: T, patch: Partial<T>) {
  for (const [key, value] of Object.entries(patch))
    if (value !== undefined) (target as Record<string, unknown>)[key] = value
}
