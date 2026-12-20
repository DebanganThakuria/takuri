// The browser cache (IndexedDB): a copy of each story and the shelf, so Takuri
// shows them instantly. The story folders on disk are the copy of record.

import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import type { ProjectMeta } from '../meta'
import type { Project } from '../types'

const INDEX_KEY = 'takuri:index'
const projectKey = (id: string) => `takuri:project:${id}`

/** The cached shelf, newest first. */
export async function cachedIndex() {
  return ((await idbGet(INDEX_KEY)) as ProjectMeta[] | undefined) ?? []
}

/** Replaces the cached shelf. */
export function cacheIndex(metas: ProjectMeta[]) {
  return idbSet(INDEX_KEY, metas)
}

/** The cached copy of a story, if any. */
export async function cachedProject(id: string) {
  return ((await idbGet(projectKey(id))) as Project | undefined) ?? null
}

/** Caches a copy of a story. */
export function cacheProject(p: Project) {
  return idbSet(projectKey(p.id), p)
}

/** Drops a story from the cache. */
export function uncacheProject(id: string) {
  return idbDel(projectKey(id))
}

/** The shelf with `meta` first and any older card for the same story removed. */
export function withMeta(metas: ProjectMeta[], meta: ProjectMeta) {
  return [meta, ...metas.filter((m) => m.id !== meta.id)]
}
