// Reading the story: its overview, chapters, search and where the writer is.

import { escapeRe, totalWords, wordsOf } from '../../cache'
import { orderedChapters } from '../../model'
import { currentRoute } from '../../router'
import type { Chapter, Project } from '../../types'
import { readSelection } from '../../writerSelection'
import { page, textPage } from '../page'
import { find, type Handler } from '../tool'

const CHAPTERS_PER_PAGE = 100
const CHARACTERS_PER_PAGE = 12_000
const MATCHES_PER_PAGE = 30
const EXCERPT_REACH = 100
const MAX_SELECTION = 20_000

/** The text around `length` characters at `at`, on one line. */
export function excerptAt(text: string, at: number, length: number) {
  const from = Math.max(0, at - EXCERPT_REACH)
  const to = at + length + EXCERPT_REACH
  const cut = text.slice(from, to).replace(/\s+/g, ' ')
  return `${from > 0 ? '…' : ''}${cut}${to < text.length ? '…' : ''}`
}

/** A chapter's details, without its text. */
function chapterRow(p: Project, c: Chapter, number: number) {
  return {
    chapterId: c.id,
    number,
    title: c.title,
    volumeId: c.volumeId,
    status: c.status,
    words: wordsOf(c),
    synopsis: c.synopsis,
    povId: c.povId,
    pov: p.entities.find((e) => e.id === c.povId)?.name,
    wordGoal: c.wordGoal,
    releaseDate: c.releaseDate,
  }
}

function getStory(_: unknown, p: Project) {
  return {
    storyId: p.id,
    title: p.title,
    subtitle: p.subtitle,
    author: p.author,
    genre: p.genre,
    synopsis: p.synopsis,
    dailyGoal: p.dailyGoal,
    calendar: { unit: p.calendar.unit, eras: p.calendar.eras.map(({ name, start }) => ({ name, start })) },
    counts: {
      chapters: p.chapters.length,
      words: totalWords(p.chapters),
      entries: p.entities.length,
      events: p.events.length,
      arcs: p.arcs.length,
      plants: p.plants.length,
      boards: p.boards.length,
      maps: p.maps.length,
    },
    volumes: p.volumes
      .toSorted((a, b) => a.order - b.order)
      .map((v) => ({ volumeId: v.id, title: v.title, chapters: p.chapters.filter((c) => c.volumeId === v.id).length })),
    powerSystems: p.powerSystems.map((s) => ({
      powerSystemId: s.id,
      name: s.name,
      stats: s.stats,
      tiers: s.tiers.map((t, index) => ({ tierId: t.id, index, name: t.name, description: t.description })),
    })),
  }
}

function listChapters({ volumeId, cursor }: { volumeId?: string; cursor?: string }, p: Project) {
  if (volumeId) find(p.volumes, volumeId, 'volume', 'get_story')
  const rows = orderedChapters(p)
    .map((c, i) => chapterRow(p, c, i + 1))
    .filter((c) => !volumeId || c.volumeId === volumeId)
  const { items, ...rest } = page(rows, cursor, CHAPTERS_PER_PAGE)
  return { chapters: items, ...rest }
}

function readChapter({ chapterId, cursor }: { chapterId: string; cursor?: string }, p: Project) {
  const c = find(p.chapters, chapterId, 'chapter', 'list_chapters')
  const number = orderedChapters(p).indexOf(c) + 1
  return { ...chapterRow(p, c, number), ...textPage(c.body, cursor, CHARACTERS_PER_PAGE) }
}

function searchChapters({ query, cursor }: { query: string; cursor?: string }, p: Project) {
  const pattern = new RegExp(escapeRe(query), 'giu')
  const matches = orderedChapters(p).flatMap((c, i) =>
    [...c.body.matchAll(pattern)].map((m) => ({
      chapterId: c.id,
      number: i + 1,
      title: c.title,
      offset: m.index,
      excerpt: excerptAt(c.body, m.index, m[0].length),
    })),
  )
  const { items, ...rest } = page(matches, cursor, MATCHES_PER_PAGE)
  return { matches: items, ...rest }
}

/** The chapter or entry the screen shows, with the text being edited there. */
function openDocument(p: Project, screen: string, a?: string, b?: string) {
  if (screen === 'write') {
    const c = p.chapters.find((x) => x.id === a)
    return c && { id: c.id, body: c.body, shown: { chapter: { chapterId: c.id, title: c.title } } }
  }
  if (screen === 'codex') {
    const e = p.entities.find((x) => x.id === b)
    return e && { id: e.id, body: e.body, shown: { entry: { entryId: e.id, name: e.name, kind: e.kind } } }
  }
  return undefined
}

function getWriterPlace(_: unknown, p: Project) {
  const [screen = 'home', a, b] = currentRoute()
  const open = openDocument(p, screen, a, b)
  const selection = readSelection()
  return {
    storyId: p.id,
    screen,
    ...open?.shown,
    ...(screen === 'atlas' ? { mapId: a ?? p.maps[0]?.id } : {}),
    ...(screen === 'board' ? { boardId: a ?? p.boards[0]?.id } : {}),
    ...(open && selection?.docId === open.id
      ? {
          selection: {
            text: selection.text.slice(0, MAX_SELECTION),
            truncated: selection.text.length > MAX_SELECTION,
            from: selection.from,
            to: selection.to,
            textBefore: open.body.slice(Math.max(0, selection.from - EXCERPT_REACH), selection.from),
            textAfter: open.body.slice(selection.to, selection.to + EXCERPT_REACH),
          },
        }
      : {}),
  }
}

/** The handlers of the tools that read the story and its chapters. */
export const storyTools = {
  get_story: getStory,
  list_chapters: listChapters,
  read_chapter: readChapter,
  search_chapters: searchChapters,
  get_writer_place: getWriterPlace,
} satisfies Record<string, Handler>
