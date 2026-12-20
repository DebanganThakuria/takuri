// Stories on disk: open, save, create, delete to trash, import, and watch the
// open story for changes made outside Takuri.

import type { Project } from '../types'
import { uid } from '../util'
import { useStore } from '../store'
import { cacheProject, cachedProject } from './cache'
import { StorageError } from './errors'
import { INDEX_FILE, LEGACY_INDEX_FILE } from './format/common'
import { STORY_FILE } from './format/paths'
import { readStory } from './format/read'
import { hasPermission, pickDirectory } from './handles'
import { createStoryFolder, moveToTrash } from './library'
import { applyRead, describeChanges } from './merge'
import { library, requireRoot, storyFolder } from './state'
import { StoryFolder, readFiles, serial } from './sync'

/** The folder a story lives in, inside the library. */
export const folderOf = (id: string) => library.folders.get(id)

/** A story read from disk. `dirty` when it should be saved soon (older format, or files given ids). */
interface LoadedStory {
  project: Project
  dirty: boolean
  /** Problems found in files that were still read; see `warnToast`. */
  warnings: string[]
}

/** Reads a story from its folder. Falls back to the browser cache, or null when neither has it. */
export async function loadStory(id: string): Promise<LoadedStory | null> {
  const folder = library.folders.get(id)
  const cached = await cachedProject(id)
  if (!folder) return cached ? { project: cached, dirty: true, warnings: [] } : null
  try {
    return await serial(async () => {
      const root = await requireRoot()
      const state = new StoryFolder(await root.getDirectoryHandle(folder))
      library.states.set(folder, state)
      const r = await state.read(cached ?? undefined)
      const project = { ...r.project, id }
      await cacheProject(project)
      return { project, dirty: r.legacy || r.adopted.length > 0, warnings: r.warnings }
    })
  } catch (err) {
    console.warn('Could not read the story folder', err)
    return cached ? { project: cached, dirty: false, warnings: [] } : null
  }
}

/** One toast for the problems found while reading story files: the first one, and how many more there are. */
export function warnToast(warnings: string[]) {
  if (!warnings.length) return
  const more = warnings.length > 1 ? ` (and ${warnings.length - 1} more)` : ''
  useStore.getState().toast(`Some files were read with problems: ${warnings[0]}${more}`, { tone: 'warn' })
}

/** Writes a story to its folder (making the folder first if it has none). Throws when it cannot. */
export function saveStory(p: Project) {
  return serial(async () => {
    const root = await requireRoot()
    const latest = useStore.getState().project
    if (latest?.id === p.id) p = latest
    let folder = library.folders.get(p.id)
    const fresh = !folder
    if (!folder) {
      folder = await createStoryFolder(root, p.title)
      library.folders.set(p.id, folder)
    }
    try {
      const state = await storyFolder(folder, true)
      const r = await state.write(p, fresh)
      if (r.conflicts.length) setTimeout(() => void pull(), 0)
      if (r.blocked.length)
        throw new StorageError(
          `Takuri cannot read ${r.blocked[0]} and will not write over it. Fix or remove it.`,
          'retry',
        )
    } catch (err) {
      // A folder moved or deleted outside Takuri is made again on the next try. After any other failure what
      // Takuri knows about the files is still right, and forgetting it would make every file look changed outside.
      if ((err as Error).name === 'NotFoundError') library.states.delete(folder)
      throw err
    }
    return folder
  })
}

/** Makes a folder for a new story and writes all of it. Returns the folder name. */
export function createStory(p: Project) {
  return serial(async () => {
    const root = await requireRoot()
    const folder = await createStoryFolder(root, p.title)
    const state = new StoryFolder(await root.getDirectoryHandle(folder))
    await state.write(p, true)
    library.folders.set(p.id, folder)
    library.states.set(folder, state)
    await cacheProject(p)
    return folder
  })
}

/** Moves a story's folder to the library's .trash folder. Returns where it went, or null if it had no folder. */
export function trashStory(id: string) {
  return serial(async () => {
    const folder = library.folders.get(id)
    if (!folder) return null
    const root = await requireRoot()
    const to = await moveToTrash(root, folder)
    library.folders.delete(id)
    library.states.delete(folder)
    return to
  })
}

/** Asks for a story folder from anywhere and reads it. Null when cancelled; throws when it holds no story. */
export async function readOutsideFolder(): Promise<Project | null> {
  const dir = await pickDirectory('takuri-import')
  if (!dir) return null
  const { raw } = await readFiles(dir)
  if (![STORY_FILE, INDEX_FILE, LEGACY_INDEX_FILE].some((f) => raw.has(f)))
    throw new Error('That folder has no Takuri story in it.')
  const { project } = await readStory(raw)
  project.id ||= uid('prj')
  return project
}

let watching: string | null = null
let timer: ReturnType<typeof setInterval> | undefined

/** Checks the open story's folder for changes from other programs and merges them, with Undo. */
async function pull() {
  const id = watching
  const folder = id ? library.folders.get(id) : undefined
  const state = folder ? library.states.get(folder) : undefined
  if (!id || !state || !library.root || !(await hasPermission(library.root))) return
  await serial(async () => {
    const current = useStore.getState().project
    if (current?.id !== id || library.states.get(folder!) !== state) return
    const changed = await state.changes(current)
    if (!changed.length) return
    const r = await state.readChanged(changed, current)
    const st = useStore.getState()
    st.update((d) => applyRead(d, r))
    warnToast(r.warnings)
    st.toast(`Updated from folder: ${describeChanges(changed)}`, {
      tone: 'success',
      action: { label: 'Undo', run: () => useStore.getState().undo() },
    })
  }).catch((err) => console.warn('Could not check the story folder for changes', err))
}

/** Starts watching a story's folder for outside changes, every 2.5 seconds. */
export function watchStory(id: string) {
  watching = id
  timer ??= setInterval(() => void pull(), 2500)
}

/** Stops watching. */
export function unwatchStory() {
  watching = null
  if (timer) clearInterval(timer)
  timer = undefined
}
