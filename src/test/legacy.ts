// Files as Takuri 1 wrote them (format takuri/1): chapters and codex entries in
// Markdown, everything else in one takuri.json index. Used to test reading and
// migrating old folders.

import type { Project } from '../lib/types'
import { chapterFile, entityFile, recordPaths } from '../lib/files'

/** Drops the front matter fields takuri/1 did not have. */
const strip = (text: string) => text.replace(/^(created|updated): .*\n/gm, '').replace(/^( *- )id: [^\n]*\n +/gm, '$1')

/** A story in format takuri/1, as text files only (no images). */
export function legacyFiles(p: Project, indexName = 'takuri.json') {
  const files = new Map<string, string>()
  const paths = recordPaths(p)
  for (const c of p.chapters) files.set(paths.get(c.id)!, strip(chapterFile(p, c)))
  for (const e of p.entities) files.set(paths.get(e.id)!, strip(entityFile(p, e)))
  const { chapters, entities, ...rest } = p
  files.set(
    indexName,
    JSON.stringify({
      format: 'takuri/1',
      ...rest,
      cover: undefined,
      maps: p.maps.map((m) => ({ ...m, image: undefined })),
      manifest: { chapters: chapters.map((c) => c.id), entities: entities.map((e) => e.id) },
    }),
  )
  return files
}
