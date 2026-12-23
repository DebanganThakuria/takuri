// A story folder as a zip, and back.

import type { Project } from '../../types'
import { withoutSuggestions } from '../../suggestions'
import { slugify } from '../../util'
import type { FileData, FileMap } from './common'
import { projectToFiles } from './write'

/** The story's folder, zipped: the same files Takuri keeps on disk, but for any suggestions. */
export async function projectToZip(p: Project): Promise<Blob> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const root = zip.folder(slugify(p.title))!
  for (const [path, data] of projectToFiles(withoutSuggestions(p))) root.file(path, data)
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
}

/** The files in a zip, with a shared top-level folder stripped. */
export async function zipToFiles(file: Blob): Promise<FileMap> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const out = new Map<string, FileData>()
  const entries = Object.values(zip.files).filter((f) => !f.dir && !f.name.split('/').some((s) => s.startsWith('.')))
  const prefix = entries.every((f) => f.name.includes('/')) ? entries[0].name.split('/')[0] + '/' : ''
  const strip = entries.every((f) => f.name.startsWith(prefix)) ? prefix : ''
  for (const f of entries) {
    const path = f.name.slice(strip.length)
    if (path.endsWith('.md') || path.endsWith('.json')) out.set(path, await f.async('string'))
    else out.set(path, await f.async('blob'))
  }
  return out
}
