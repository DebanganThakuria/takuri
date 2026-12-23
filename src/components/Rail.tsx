import { useState } from 'react'
import { Search, Settings } from 'lucide-react'
import { NAV } from '../app/nav'
import { useStore } from '../lib/store'
import { routeHref } from '../lib/router'
import { AssistantIndicator } from './assistant/AssistantIndicator'
import { Logo } from './Logo'
import { SaveIndicator } from './SaveIndicator'
import { StorySwitcher } from './StorySwitcher'

/** The left navigation rail: story switcher, screens, search, settings and the assistant and save indicators. */
export function Rail({ active }: { active: string }) {
  const setPalette = useStore((s) => s.setPalette)
  const [switcher, setSwitcher] = useState<DOMRect | null>(null)
  return (
    <nav className="rail" aria-label="Main">
      <button
        className="rail-logo"
        title="Switch story"
        aria-haspopup="menu"
        aria-expanded={!!switcher}
        onClick={(e) => setSwitcher(switcher ? null : e.currentTarget.getBoundingClientRect())}
      >
        <Logo size={30} />
      </button>
      <div className="rail-items">
        {NAV.map((n) => (
          <a
            key={n.id}
            href={routeHref(n.id === 'home' ? '' : n.id)}
            className={`rail-item ${active === n.id ? 'on' : ''}`}
            aria-current={active === n.id ? 'page' : undefined}
          >
            <n.icon />
            <span>{n.label}</span>
          </a>
        ))}
      </div>
      <div className="rail-foot">
        <button className="rail-item" onClick={() => setPalette(true)} title="Search and commands (⌘K)">
          <Search />
          <span>Search</span>
        </button>
        <a href={routeHref('settings')} className={`rail-item ${active === 'settings' ? 'on' : ''}`}>
          <Settings />
          <span>Settings</span>
        </a>
        <AssistantIndicator />
        <SaveIndicator />
      </div>
      {switcher && <StorySwitcher anchor={switcher} onClose={() => setSwitcher(null)} />}
    </nav>
  )
}
