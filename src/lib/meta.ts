// What the shelf shows for each story, without loading the whole story.

import type { Project } from './types'
import { totalWords } from './cache'

/** A story's card on the shelf. */
export interface ProjectMeta {
  id: string
  title: string
  subtitle: string
  author?: string
  genre?: string
  updatedAt: number
  words: number
  chapters: number
  cover?: string
  coverTheme?: string
  /** The chapter edited last, for "continue writing". */
  last?: { id: string; title: string; excerpt: string }
  /** The story's folder inside the library. Missing for stories kept only in the browser. */
  folder?: string
}

/** The shelf card for a story. */
export function metaOf(p: Project, folder?: string): ProjectMeta {
  let last: Project['chapters'][number] | undefined
  for (const c of p.chapters) if (!last || c.updatedAt > last.updatedAt) last = c
  return {
    id: p.id,
    title: p.title,
    subtitle: p.subtitle,
    author: p.author,
    genre: p.genre,
    updatedAt: p.updatedAt,
    words: totalWords(p.chapters),
    chapters: p.chapters.length,
    cover: p.cover,
    coverTheme: p.coverTheme,
    last: last ? { id: last.id, title: last.title, excerpt: excerptOf(last.body) } : undefined,
    folder,
  }
}

/** The last paragraph of real prose, for previews. */
export function excerptOf(md: string, max = 240) {
  const paras = md
    .replace(/%%[\s\S]*?%%/g, '')
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('#') && !x.startsWith('>') && !/^[-*]\s/.test(x) && !/^(\* ?){3}$/.test(x))
  const t = (paras[paras.length - 1] ?? '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[*_`]/g, '')
  return t.length > max ? '…' + t.slice(-max).replace(/^\S*\s/, '') : t
}
