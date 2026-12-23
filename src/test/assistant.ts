import { expect } from 'vitest'
import { callTool } from '../lib/assistant/registry'
import { sampleProject } from '../lib/sample'
import { useStore } from '../lib/store'
import type { Project, TileMap } from '../lib/types'

/** The open story. */
export const project = () => useStore.getState().project!

/** Opens a fresh sample story. */
export function openSample(): Project {
  const p = sampleProject()
  useStore.setState({ project: p, past: [], future: [], activity: [], lastTag: null, toasts: [] })
  return p
}

/** The data of a call that must succeed. A changing tool is given the open story's id. */
export async function call<T = Record<string, never>>(name: string, input: object = {}, changes = false): Promise<T> {
  const result = await callTool(name, changes ? { storyId: project().id, ...input } : input)
  if (!result.ok) throw new Error(`${name}: ${result.error}`)
  return result.data as T
}

/** The data of a changing call that must succeed. */
export const change = <T = Record<string, never>>(name: string, input: object = {}) => call<T>(name, input, true)

/** The error of a call that must fail and leave the story as it was. */
export async function refusal(name: string, input: object = {}): Promise<string> {
  const before = useStore.getState().project
  const result = await callTool(name, before ? { storyId: before.id, ...input } : input)
  expect(useStore.getState().project).toBe(before)
  if (result.ok) throw new Error(`${name} should have been refused`)
  return result.error
}

/** The error of a reading call that must fail. */
export async function readRefusal(name: string, input: object = {}): Promise<string> {
  const result = await callTool(name, input)
  if (result.ok) throw new Error(`${name} should have been refused`)
  return result.error
}

/** The codex entry called `name`. */
export const entry = (name: string) => project().entities.find((e) => e.name === name)!

/** The chapter called `title`. */
export const chapter = (title: string) => project().chapters.find((c) => c.title === title)!

/** The sample story's hex map. */
export const tileMap = () => project().maps.find((m): m is TileMap => m.kind === 'tiles')!
