// Small helpers over directory handles: walk, read, write, copy and remove.

import type { DirHandle } from './handles'

/** The entries of a directory. */
export function entries(dir: FileSystemDirectoryHandle): AsyncIterable<FileSystemHandle> {
  return (dir as unknown as { values: () => AsyncIterable<FileSystemHandle> }).values()
}

/** The directory holding `path` (relative to `root`) and the last part of the path. */
async function parentOf(root: FileSystemDirectoryHandle, path: string, create: boolean) {
  const parts = path.split('/')
  let dir = root
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create })
  return { dir, name: parts[parts.length - 1] }
}

/** Writes a file, creating folders on the way. Returns its new modification time. */
export async function writeFile(root: FileSystemDirectoryHandle, path: string, data: string | Blob) {
  const { dir, name } = await parentOf(root, path, true)
  const fh = await dir.getFileHandle(name, { create: true })
  const w = await fh.createWritable()
  try {
    await w.write(data)
    await w.close()
  } catch (err) {
    // Release the half-written copy; the file itself is only replaced by a close that succeeds.
    await w.abort().catch(() => undefined)
    throw err
  }
  return (await fh.getFile()).lastModified
}

/** Whether a file exists at `path` (relative to `root`). */
export async function fileExists(root: FileSystemDirectoryHandle, path: string) {
  try {
    const { dir, name } = await parentOf(root, path, false)
    await dir.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

/** Removes a file. A file that is already gone is not an error. */
export async function removeFile(root: FileSystemDirectoryHandle, path: string) {
  try {
    const { dir, name } = await parentOf(root, path, false)
    await dir.removeEntry(name)
  } catch (err) {
    if ((err as Error).name !== 'NotFoundError') throw err
  }
}

/** Every file under `dir` by relative path. Names starting with a dot are skipped. */
export async function readTree(dir: FileSystemDirectoryHandle, prefix = '', out = new Map<string, File>()) {
  for await (const h of entries(dir)) {
    if (h.name.startsWith('.')) continue
    const path = prefix + h.name
    if (h.kind === 'directory') await readTree(h as FileSystemDirectoryHandle, path + '/', out)
    else out.set(path, await (h as FileSystemFileHandle).getFile())
  }
  return out
}

/** Names of the entries directly inside `dir`. */
export async function names(dir: FileSystemDirectoryHandle) {
  const out = new Set<string>()
  for await (const h of entries(dir)) out.add(h.name)
  return out
}

/** Whether `dir` has a file called `name`. */
export async function hasFile(dir: FileSystemDirectoryHandle, name: string) {
  try {
    await dir.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

/** Copies every file under `from` into `to`, keeping the layout (dot files included). */
export async function copyDir(from: FileSystemDirectoryHandle, to: DirHandle) {
  for await (const h of entries(from)) {
    if (h.kind === 'directory')
      await copyDir(h as FileSystemDirectoryHandle, await to.getDirectoryHandle(h.name, { create: true }))
    else await writeFile(to, h.name, await (h as FileSystemFileHandle).getFile())
  }
}
