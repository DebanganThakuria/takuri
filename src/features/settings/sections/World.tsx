import { Plus } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { defaultPowerSystem } from '../../../lib/actions'
import { CalendarSettings } from './CalendarSettings'
import { PowerSystemCard } from './PowerSystemCard'

/** The story's world rules: power systems and the calendar. */
export function World() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  return (
    <>
      <section className="set-card panel">
        <h2>Power systems</h2>
        <p className="muted small set-intro">
          Cultivation realms, magic ranks, levels, guild grades. Characters record their tier and stats per chapter in
          the codex.
        </p>
        {p.powerSystems.map((sys) => (
          <PowerSystemCard key={sys.id} sys={sys} />
        ))}
        <button className="btn" onClick={() => update((d) => void d.powerSystems.push(defaultPowerSystem()))}>
          <Plus /> New power system
        </button>
      </section>
      <CalendarSettings />
    </>
  )
}
