// Folder handles from the File System Access API: support, the picker,
// permission, and the library folder remembered between visits.

import { get as idbGet, set as idbSet } from 'idb-keyval'

/** A directory handle, with the permission methods Chromium adds. */
export type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>
}

const LIBRARY_KEY = 'takuri:library'

/** Whether this browser can keep stories in a folder (Chrome, Edge, Brave, Arc, Opera, Vivaldi). */
export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

/** Asks the writer for a folder. Null when they cancel. */
export async function pickDirectory(id = 'takuri'): Promise<DirHandle | null> {
  try {
    const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker
    return await pick({ mode: 'readwrite', id })
  } catch (err) {
    if ((err as Error).name !== 'AbortError') console.warn('Could not open the folder picker', err)
    return null
  }
}

/** Whether Takuri may read and write `h`. With `ask`, shows the browser's prompt (needs a click). */
export async function hasPermission(h: DirHandle, ask = false) {
  if (!h.queryPermission) return true
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  if (!ask || !h.requestPermission) return false
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
}

/** The library folder chosen last time, if any. */
export async function loadLibraryHandle() {
  return ((await idbGet(LIBRARY_KEY)) as DirHandle | undefined) ?? null
}

/** Remembers the library folder for the next visit. */
export function saveLibraryHandle(h: DirHandle) {
  return idbSet(LIBRARY_KEY, h)
}
