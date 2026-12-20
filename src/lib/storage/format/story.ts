// Reading story.md, the file that names the story and holds its volumes.

import type { Project, Volume } from '../../types'
import { now, uid } from '../../util'
import { fileToDataURL, list, readTime, str } from './common'
import type { ReadContext } from './records'

/** Gives every item of a list an id and fills in missing fields, for lists edited by hand. Keeps the item's key order. */
export function withIds<T extends { id: string }>(items: Record<string, unknown>[], prefix: string, defaults: object) {
  return items
    .filter((x) => x && typeof x === 'object')
    .map((x) => {
      const item: Record<string, unknown> = { ...x, id: typeof x.id === 'string' && x.id ? x.id : uid(prefix) }
      for (const [key, value] of Object.entries(defaults)) if (!(key in item)) item[key] = value
      return item as unknown as T
    })
}

/** Applies story.md: details, volumes and calendar in front matter, the synopsis as body. */
export async function readStoryFile(ctx: ReadContext, data: Record<string, unknown>, body: string) {
  const { p, touched } = ctx
  if (!ctx.partial) {
    p.id = str(data.id) || p.id
    p.createdAt = readTime(data.created, p.createdAt)
    p.updatedAt = readTime(data.updated, p.updatedAt)
    if (data.contents && typeof data.contents === 'object') ctx.contents = data.contents as Record<string, unknown>
  }
  p.title = str(data.title, 'Untitled story')
  p.subtitle = str(data.subtitle)
  p.author = str(data.author)
  p.genre = str(data.genre)
  p.synopsis = body
  p.coverTheme = typeof data.cover_theme === 'string' ? data.cover_theme : undefined
  p.dailyGoal = typeof data.daily_goal === 'number' ? data.daily_goal : 1500
  const cal = data.calendar as Project['calendar'] | undefined
  p.calendar =
    cal && typeof cal === 'object' ? { unit: str(cal.unit, 'Year'), eras: list(cal.eras) } : { unit: 'Year', eras: [] }
  const vols = withIds<Volume>(list(data.volumes), 'vol', { title: 'Volume', order: 0 })
  p.volumes = vols.length ? vols : p.volumes
  const cover = typeof data.cover === 'string' ? data.cover : ''
  const file = cover ? ctx.raw.get(cover) : undefined
  if (file) p.cover = await fileToDataURL(cover, file)
  else if (!cover) p.cover = undefined
  for (const k of ['title', 'subtitle', 'author', 'genre', 'synopsis', 'coverTheme', 'dailyGoal', 'calendar'] as const)
    touched.keys.add(k)
  touched.keys.add('volumes').add('cover')
}

/** A story with nothing in it yet, keeping `base`'s id so records can be matched. */
export function emptyProject(base?: Project): Project {
  const t = now()
  return {
    id: base?.id ?? '',
    title: '',
    subtitle: '',
    author: '',
    genre: '',
    synopsis: '',
    createdAt: t,
    updatedAt: t,
    dailyGoal: 1500,
    writingLog: {},
    volumes: [],
    chapters: [],
    entities: [],
    boards: [],
    lanes: [],
    events: [],
    maps: [],
    arcs: [],
    plants: [],
    powerSystems: [],
    calendar: { unit: 'Year', eras: [] },
  }
}
