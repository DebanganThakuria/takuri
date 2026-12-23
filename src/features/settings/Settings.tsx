import { BookOpen, Bot, Globe, HardDrive, Info, Keyboard, Palette, PenLine, Waypoints } from 'lucide-react'
import { useStore } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { About } from './sections/About'
import { Appearance } from './sections/Appearance'
import { Assistant } from './sections/Assistant'
import { BoardSettings } from './sections/BoardSettings'
import { Data } from './sections/Data'
import { Shortcuts } from './sections/Shortcuts'
import { Story } from './sections/Story'
import { World } from './sections/World'
import { Writing } from './sections/Writing'
import '../../styles/settings.css'
import { GuideButton } from '../../components/guide/GuideButton'

/** The settings sections; some only make sense with a story open. */
const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette, needsProject: false },
  { id: 'writing', label: 'Writing', icon: PenLine, needsProject: false },
  { id: 'story', label: 'Story details', icon: BookOpen, needsProject: true },
  { id: 'world', label: 'World rules', icon: Globe, needsProject: true },
  { id: 'board', label: 'Board', icon: Waypoints, needsProject: false },
  { id: 'data', label: 'Files, sync & AI', icon: HardDrive, needsProject: true },
  { id: 'assistant', label: 'Assistant', icon: Bot, needsProject: false },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, needsProject: false },
  { id: 'about', label: 'About', icon: Info, needsProject: false },
] as const

/** The settings screen: a section list and the chosen section. */
export function Settings({ section }: { section?: string }) {
  const project = useStore((s) => s.project)
  const sections = SECTIONS.filter((s) => project || !s.needsProject)
  const cur = sections.find((s) => s.id === section) ?? sections[0]
  return (
    <div className="page">
      <div className="page-inner settings">
        <header className="page-head">
          <div className="grow">
            {!project && (
              <a className="btn btn-ghost btn-sm" href="#/" style={{ marginBottom: '0.6rem' }}>
                ← Back to stories
              </a>
            )}
            <div className="title-row">
              <h1 className="display page-title">Settings</h1>
              <GuideButton id="settings" />
            </div>
          </div>
        </header>
        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {sections.map((s) => (
              <a key={s.id} href={routeHref('settings', s.id)} className={cur.id === s.id ? 'on' : ''}>
                <s.icon /> {s.label}
              </a>
            ))}
          </nav>
          <div className="settings-body">
            {cur.id === 'appearance' && <Appearance />}
            {cur.id === 'writing' && <Writing />}
            {cur.id === 'story' && <Story />}
            {cur.id === 'world' && <World />}
            {cur.id === 'board' && <BoardSettings />}
            {cur.id === 'data' && <Data />}
            {cur.id === 'assistant' && <Assistant />}
            {cur.id === 'shortcuts' && <Shortcuts />}
            {cur.id === 'about' && <About />}
          </div>
        </div>
      </div>
    </div>
  )
}
