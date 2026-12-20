import { Eraser, Pencil, Trash } from 'lucide-react'
import { clearMap } from '../../lib/atlas/actions'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { undoToast } from '../../lib/actions'
import type { WorldMap } from '../../lib/types'
import { confirmAction, type MenuItem } from '../../components/ui'

/** The map options menu: rename, clear (tile maps), delete. Clearing and deleting ask first. */
export function mapMenuItems(
  map: WorldMap,
  ask: (title: string, value?: string) => Promise<string | null>,
): MenuItem[] {
  const { update } = useStore.getState()
  return [
    {
      label: 'Rename map',
      icon: <Pencil />,
      run: async () => {
        const n = await ask('Rename map', map.name)
        if (n) update((d) => void (d.maps.find((x) => x.id === map.id)!.name = n))
      },
    },
    ...(map.kind === 'tiles'
      ? [
          {
            label: 'Clear map',
            icon: <Eraser />,
            run: async () => {
              if (
                await confirmAction(`Clear the map “${map.name}”?`, {
                  message:
                    'Every tile, place marker, label, river, road and journey is removed. You can undo right after.',
                  confirmLabel: 'Clear map',
                })
              )
                clearMap(map.id)
            },
          },
        ]
      : []),
    { sep: true, label: '' },
    {
      label: 'Delete map',
      icon: <Trash />,
      danger: true,
      run: async () => {
        const marks = map.kind === 'image' ? `${map.pins.length} pins` : `${map.places.length} places`
        if (
          !(await confirmAction(`Delete the map “${map.name}”?`, {
            message: `Its ${marks} and ${map.journeys.length} journeys go with it. You can undo right after.`,
            confirmLabel: 'Delete map',
          }))
        )
          return
        update((d) => void (d.maps = d.maps.filter((x) => x.id !== map.id)))
        undoToast(`Deleted ${map.name}`)
        go('atlas')
      },
    },
  ]
}
