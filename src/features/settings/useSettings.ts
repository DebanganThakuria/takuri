import { useStore } from '../../lib/store'

/** The writer's settings and their setter, as a pair. */
export function useSettings() {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  return [settings, setSettings] as const
}
