// The door an agent's calls come through: the input is checked, a change must name the open story, and calls
// run strictly one at a time.

import { useStore } from '../store'
import { check } from './jsonSchema'
import { refused, type ToolResult } from './protocol'
import { TOOLS } from './schemas'
import { SWITCHED, ToolError, type Handler } from './tool'
import { boardTools } from './tools/board'
import { chapterTools } from './tools/chapters'
import { codexTools } from './tools/codex'
import { deleteTools } from './tools/delete'
import { mapTools } from './tools/maps'
import { plotTools } from './tools/plot'
import { storyTools } from './tools/story'
import { suggestionTools } from './tools/suggestions'
import { timelineTools } from './tools/timeline'
import { trackingTools } from './tools/tracking'

export { setConfirm } from './confirm'
export type { ToolResult } from './protocol'

/** Every handler by tool name. */
export const HANDLERS: Readonly<Record<string, Handler>> = {
  ...storyTools,
  ...chapterTools,
  ...suggestionTools,
  ...codexTools,
  ...trackingTools,
  ...timelineTools,
  ...plotTools,
  ...boardTools,
  ...mapTools,
  ...deleteTools,
}

async function run(name: string, input: unknown, signal?: AbortSignal): Promise<ToolResult> {
  if (signal?.aborted) return refused('The call was cancelled before it ran.')
  const tool = TOOLS.find((t) => t.name === name)
  if (!tool) return refused(`There is no tool "${name}". The tools are: ${TOOLS.map((t) => t.name).join(', ')}.`)
  const problem = check(tool.input, input)
  if (problem) return refused(problem)
  const { project } = useStore.getState()
  if (!project) return refused('No story is open in Takuri. Ask the writer to open one.')
  // The story id is checked here and is no concern of the handlers.
  const { storyId, ...args } = input as Record<string, unknown>
  if (!tool.readOnly && storyId !== project.id) return refused(SWITCHED)
  try {
    return { ok: true, data: await HANDLERS[name](args as never, project, signal) }
  } catch (err) {
    if (err instanceof ToolError) return refused(err.message)
    console.warn('An assistant tool failed:', tool.name, err)
    return refused(`Takuri could not do that: ${err instanceof Error ? err.message : String(err)}`)
  }
}

let queue: Promise<unknown> = Promise.resolve()

/** Calls a tool, after the calls already waiting; aborting `signal` withdraws it. Never rejects. */
export function callTool(name: string, input: unknown = {}, signal?: AbortSignal): Promise<ToolResult> {
  const result = queue.then(() => run(name, input, signal))
  queue = result
  return result
}
