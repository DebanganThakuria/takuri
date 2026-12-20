// What Takuri knows about the library folder while it runs.

import type { DirHandle } from './handles'
import { hasPermission } from './handles'
import { StorageError } from './errors'
import { StoryFolder } from './sync'

/** The library in use, the story folders found in it, and what is known about each. */
export const library = {
  /** The library folder, once permission is granted. */
  root: null as DirHandle | null,
  /** A remembered library folder still waiting for permission. */
  pending: null as DirHandle | null,
  /** Story id -> folder name inside the library. */
  folders: new Map<string, string>(),
  /** Folder name -> what Takuri last read or wrote there. */
  states: new Map<string, StoryFolder>(),
}

/** The library folder, checked for permission. Throws a StorageError with the fix when it cannot be used. */
export async function requireRoot() {
  const root = library.root
  if (!root) throw new StorageError('No library folder is chosen.', 'reconnect')
  if (!(await hasPermission(root)))
    throw new StorageError('Takuri no longer has permission to use your folder.', 'reconnect')
  return root
}

/** The state of a story folder, opening (and with `create`, making) the folder when needed. */
export async function storyFolder(name: string, create = false) {
  const known = library.states.get(name)
  if (known) return known
  const root = await requireRoot()
  const state = new StoryFolder(await root.getDirectoryHandle(name, { create }))
  library.states.set(name, state)
  return state
}

/** Forgets everything about the current library and starts using `root`. */
export function resetLibrary(root: DirHandle | null) {
  library.root = root
  library.pending = null
  library.folders.clear()
  library.states.clear()
}
