// Project -> files, in format takuri/2. Every record is a Markdown file with its
// data in front matter; prose and summaries go in the body.

import type { Chapter, Entity, Project } from '../../types'
import { orderedChapters } from '../../model'
import { wordsOf } from '../../cache'
import { FORMAT, GENERATED_NOTE, dataURLToBlob, frontmatter, isoTime, type FileMap } from './common'
import { writeMapFile } from './mapFile'
import { AGENTS_MD, storyBible, timelineBody } from './generated'
import { AGENTS_FILE, BIBLE_FILE, LOG_FILE, PLANTS_FILE, STORY_FILE, TIMELINE_FILE, recordPaths } from './paths'

/** A chapter file: its details in front matter, the prose as the body. */
export function chapterFile(p: Project, c: Chapter) {
  const v = p.volumes.find((x) => x.id === c.volumeId)
  const pov = p.entities.find((e) => e.id === c.povId)
  return frontmatter(
    {
      id: c.id,
      title: c.title,
      volume: v?.title,
      order: c.order + 1,
      status: c.status,
      pov: pov?.name,
      synopsis: c.synopsis,
      word_goal: c.wordGoal,
      release: c.releaseDate,
      words: wordsOf(c),
      created: isoTime(c.createdAt),
      updated: isoTime(c.updatedAt),
    },
    c.body,
  )
}

/** A codex entry file. Links to other entries, chapters and tiers are written by name. */
export function entityFile(p: Project, e: Entity, image?: string) {
  const byId = (id?: string) => p.entities.find((x) => x.id === id)?.name
  const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const chapters = orderedChapters(p)
  return frontmatter(
    {
      id: e.id,
      kind: e.kind,
      name: e.name,
      aliases: e.aliases,
      summary: e.summary,
      role: e.role,
      status: e.status,
      parent: byId(e.parentId),
      members: e.memberIds?.map(byId).filter(Boolean),
      tags: e.tags,
      color: e.color,
      facts: Object.fromEntries(e.fields.filter((f) => f.key || f.value).map((f) => [f.key, f.value])),
      power_system: sys?.name,
      progression: e.progression.map((pr) => ({
        id: pr.id,
        chapter: chapters.find((c) => c.id === pr.chapterId)?.title,
        label: pr.label,
        tier: pr.tier !== undefined ? sys?.tiers[pr.tier]?.name : undefined,
        stats: Object.keys(pr.stats).length ? pr.stats : undefined,
        note: pr.note,
      })),
      image,
      created: isoTime(e.createdAt),
      updated: isoTime(e.updatedAt),
    },
    e.body,
  )
}

/** Every file of a story folder, generated files and images included. Records avoid the paths in `reserved`. */
export function projectToFiles(p: Project, reserved?: ReadonlySet<string>): FileMap {
  const files: FileMap = new Map()
  const asset = (name: string, url?: string) => {
    if (!url || !url.startsWith('data:')) return undefined
    const { blob, ext } = dataURLToBlob(url)
    const path = `assets/${name}.${ext}`
    files.set(path, blob)
    return path
  }
  const paths = recordPaths(p, reserved)

  files.set(
    STORY_FILE,
    frontmatter(
      {
        format: FORMAT,
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        author: p.author,
        genre: p.genre,
        cover: asset('cover', p.cover),
        cover_theme: p.coverTheme,
        daily_goal: p.dailyGoal,
        calendar: p.calendar,
        volumes: p.volumes,
        created: isoTime(p.createdAt),
        updated: isoTime(p.updatedAt),
        contents: {
          chapters: p.chapters.map((c) => c.id),
          codex: p.entities.map((e) => e.id),
          boards: p.boards.map((b) => b.id),
          arcs: p.arcs.map((a) => a.id),
          maps: p.maps.map((m) => m.id),
          world: p.powerSystems.map((s) => s.id),
        },
      },
      p.synopsis,
    ),
  )
  files.set(LOG_FILE, frontmatter({ days: p.writingLog }, 'Words written per day, counted by Takuri.\n'))
  for (const c of p.chapters) {
    files.set(paths.get(c.id)!, chapterFile(p, c))
    for (const s of c.snapshots ?? [])
      files.set(paths.get(s.id)!, frontmatter({ id: s.id, chapter: c.id, label: s.label, at: isoTime(s.at) }, s.body))
  }
  for (const e of p.entities) files.set(paths.get(e.id)!, entityFile(p, e, asset(e.id, e.image)))
  for (const b of p.boards) files.set(paths.get(b.id)!, frontmatter({ ...b }))
  files.set(TIMELINE_FILE, frontmatter({ lanes: p.lanes, events: p.events }, timelineBody(p)))
  for (const a of p.arcs) {
    const { summary, ...rest } = a
    files.set(paths.get(a.id)!, frontmatter({ ...rest }, summary))
  }
  files.set(PLANTS_FILE, frontmatter({ plants: p.plants }))
  for (const m of p.maps)
    files.set(
      paths.get(m.id)!,
      m.kind === 'tiles' ? writeMapFile(m) : frontmatter({ ...m, image: asset(m.id, m.image) }),
    )
  for (const s of p.powerSystems) files.set(paths.get(s.id)!, frontmatter({ ...s }))
  files.set(AGENTS_FILE, AGENTS_MD)
  files.set(BIBLE_FILE, `${GENERATED_NOTE}\n\n${storyBible(p)}`)
  return files
}
