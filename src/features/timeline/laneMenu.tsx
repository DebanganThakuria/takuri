import { ChevronDown, ChevronUp, Pencil, Trash } from 'lucide-react'
import { useStore } from '../../lib/store'
import { undoToast } from '../../lib/actions'
import type { Lane, Project } from '../../lib/types'
import { SWATCHES } from '../../lib/util'
import { confirmAction, type MenuItem } from '../../components/ui'

/** The options for a timeline row: rename, recolour, reorder, delete. `ask` prompts for the new name. */
export function laneMenuItems(
  p: Project,
  lane: Lane,
  i: number,
  ask: (title: string, value?: string) => Promise<string | null>,
): MenuItem[] {
  const { update } = useStore.getState()
  return [
    {
      label: 'Rename',
      icon: <Pencil />,
      run: async () => {
        const n = await ask('Rename thread', lane.name)
        if (n) update((d) => void (d.lanes.find((l) => l.id === lane.id)!.name = n))
      },
    },
    {
      label: 'Change colour',
      icon: (
        <span
          className="dot"
          style={{ width: 14, height: 14, borderRadius: 7, background: lane.color, display: 'inline-block' }}
        />
      ),
      run: () =>
        update(
          (d) =>
            void (d.lanes.find((l) => l.id === lane.id)!.color =
              SWATCHES[(SWATCHES.indexOf(lane.color) + 1) % SWATCHES.length]),
        ),
    },
    ...(i > 0
      ? [
          {
            label: 'Move up',
            icon: <ChevronUp />,
            run: () => update((d) => void d.lanes.splice(i - 1, 0, d.lanes.splice(i, 1)[0])),
          },
        ]
      : []),
    ...(i < p.lanes.length - 1
      ? [
          {
            label: 'Move down',
            icon: <ChevronDown />,
            run: () => update((d) => void d.lanes.splice(i + 1, 0, d.lanes.splice(i, 1)[0])),
          },
        ]
      : []),
    { sep: true, label: '' },
    {
      label: 'Delete thread and its events',
      icon: <Trash />,
      danger: true,
      run: async () => {
        const n = p.events.filter((e) => e.laneId === lane.id).length
        if (
          !(await confirmAction(`Delete the “${lane.name}” row?`, {
            message: n
              ? `Its ${n} ${n === 1 ? 'event goes' : 'events go'} with it. You can undo right after.`
              : 'It has no events.',
            confirmLabel: 'Delete row',
          }))
        )
          return
        update((d) => {
          d.lanes = d.lanes.filter((l) => l.id !== lane.id)
          d.events = d.events.filter((e) => e.laneId !== lane.id)
        })
        undoToast(`Deleted ${lane.name}`)
      },
    },
  ]
}
