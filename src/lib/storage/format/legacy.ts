// Format takuri/1: chapters and codex entries as Markdown, everything else in
// one takuri.json index (skein.json before the rename). Read only; the next
// save writes takuri/2 and removes the index.

import type { ImageMap, Project } from '../../types'
import { asText, fileToDataURL, type FileData } from './common'

/** Fields of the takuri/1 index that replace the story's own when the index changes. */
const INDEX_KEYS = [
  'title',
  'subtitle',
  'author',
  'genre',
  'synopsis',
  'dailyGoal',
  'volumes',
  'boards',
  'lanes',
  'events',
  'arcs',
  'plants',
  'powerSystems',
  'calendar',
] as const

/** Index fields as a takuri/1 file has them, plus asset paths and bookkeeping. */
type LegacyIndex = Partial<Project> & { format?: string; manifest?: unknown; cover?: string }

async function parseIndex(f: FileData) {
  return JSON.parse(await asText(f)) as LegacyIndex
}

/** A whole project from a takuri/1 index; chapters and entities are read from Markdown afterwards. */
export async function legacyProject(index: FileData, raw: Map<string, FileData>, base?: Project): Promise<Project> {
  const j = await parseIndex(index)
  const { manifest: _manifest, format: _format, ...rest } = j
  const p = { ...base, ...rest, chapters: [], entities: [] } as unknown as Project
  const load = async (path?: string) => {
    const f = path ? raw.get(path) : undefined
    return f && path ? fileToDataURL(path, f) : undefined
  }
  p.cover = await load(j.cover)
  p.maps = await Promise.all(
    ((p.maps ?? []) as ImageMap[]).map(async (m) => ({ ...m, kind: 'image' as const, image: await load(m.image) })),
  )
  return p
}

/** Applies a changed takuri/1 index to a copy of the open story, keeping images it does not carry. */
export async function applyLegacyIndex(p: Project, index: FileData, base: Project, touched: Set<keyof Project>) {
  const j = await parseIndex(index)
  for (const k of INDEX_KEYS) {
    if (j[k] === undefined) continue
    ;(p as unknown as Record<string, unknown>)[k] = j[k]
    touched.add(k)
  }
  if (Array.isArray(j.maps)) {
    p.maps = (j.maps as ImageMap[]).map((m) => {
      const old = base.maps.find((x) => x.id === m.id)
      return { ...m, kind: 'image' as const, image: old?.kind === 'image' ? old.image : undefined }
    })
    touched.add('maps')
  }
}

/** The record order a takuri/1 index lists, in the shape story.md uses. */
export async function legacyContents(index: FileData) {
  const { manifest } = await parseIndex(index)
  const m = (manifest ?? {}) as { chapters?: unknown; entities?: unknown }
  return { chapters: m.chapters, codex: m.entities }
}
