import type { ReactNode } from 'react'
import {
  BookOpen,
  CalendarDays,
  FileText,
  Focus,
  Map as MapIcon,
  Moon,
  Plus,
  Sprout,
  Sun,
  Waypoints,
} from 'lucide-react'
import { NAV } from '../app/nav'
import { useStore } from '../lib/store'
import { go } from '../lib/router'
import { KIND_META, addChapter, addEntity, orderedChapters } from '../lib/actions'
import { ENTITY_KINDS, type Project, type ThemeId } from '../lib/types'
import { Avatar } from './ui'

/** One result in the command palette. `text` is searched in full when the query is long enough. */
export interface PaletteItem {
  id: string
  group: string
  title: string
  hint?: string
  icon: ReactNode
  run: () => void
  text?: string
}

/** Everything the palette can find or do: screens, creation commands, the story's content and themes. */
export function paletteItems(project: Project | null): PaletteItem[] {
  const out: PaletteItem[] = []
  const st = useStore.getState()
  const theme = (t: ThemeId, label: string, dark: boolean) =>
    out.push({
      id: `theme-${t}`,
      group: 'Appearance',
      title: `Theme: ${label}`,
      icon: dark ? <Moon /> : <Sun />,
      run: () => st.setSettings({ theme: t, followSystem: false }),
    })
  if (project) {
    for (const n of NAV)
      out.push({
        id: `nav-${n.id}`,
        group: 'Go to',
        title: n.label,
        icon: <n.icon />,
        run: () => go(n.id === 'home' ? '' : n.id),
      })
    out.push({
      id: 'new-ch',
      group: 'Create',
      title: 'New chapter',
      icon: <Plus />,
      run: () => go('write', addChapter().id),
    })
    for (const k of ENTITY_KINDS)
      out.push({
        id: `new-${k}`,
        group: 'Create',
        title: `New ${KIND_META[k].label.toLowerCase()}`,
        icon: <Plus />,
        run: () => {
          const e = addEntity(k)
          go('codex', k, e.id)
        },
      })
    out.push({
      id: 'focus',
      group: 'Commands',
      title: 'Toggle focus mode',
      hint: '⌘\\',
      icon: <Focus />,
      run: () => st.setFocusMode(!st.focusMode),
    })
    for (const c of orderedChapters(project))
      out.push({
        id: c.id,
        group: 'Chapters',
        title: c.title,
        hint: c.status,
        icon: <FileText />,
        run: () => go('write', c.id),
        text: c.body,
      })
    for (const e of project.entities)
      out.push({
        id: e.id,
        group: KIND_META[e.kind].plural,
        title: e.name,
        hint: e.aliases.join(', '),
        icon: <Avatar entity={e} size={20} radius={6} />,
        run: () => go('codex', e.kind, e.id),
        text: e.body + ' ' + e.summary,
      })
    for (const b of project.boards)
      out.push({ id: b.id, group: 'Boards', title: b.name, icon: <Waypoints />, run: () => go('board', b.id) })
    for (const m of project.maps)
      out.push({ id: m.id, group: 'Maps', title: m.name, icon: <MapIcon />, run: () => go('atlas', m.id) })
    for (const ev of project.events)
      out.push({ id: ev.id, group: 'Timeline', title: ev.title, icon: <CalendarDays />, run: () => go('timeline') })
    for (const p of project.plants)
      out.push({
        id: p.id,
        group: 'Plants & payoffs',
        title: p.title,
        icon: <Sprout />,
        run: () => go('plot', 'plants'),
      })
  }
  out.push({ id: 'settings', group: 'Go to', title: 'Settings', icon: <BookOpen />, run: () => go('settings') })
  theme('sepia', 'Sepia', false)
  theme('sepia-night', 'Sepia Night', true)
  theme('salt', 'Salt (blue, white, pink)', true)
  theme('wine', 'Wine', true)
  theme('hearth', 'Hearth', true)
  theme('dusk', 'Dusk', true)
  theme('rosewater', 'Rosewater', false)
  theme('meadow', 'Sunlit', false)
  return out
}

/** How well `q` matches `s`: prefix beats substring beats subsequence; 0 means no match. */
export function score(q: string, s: string): number {
  if (!q) return 1
  const a = s.toLowerCase()
  const i = a.indexOf(q)
  if (i === 0) return 100
  if (i > 0) return 60 - Math.min(i, 40)
  // Subsequence match.
  let j = 0
  for (const ch of a) if (ch === q[j]) j++
  return j === q.length ? 10 : 0
}
