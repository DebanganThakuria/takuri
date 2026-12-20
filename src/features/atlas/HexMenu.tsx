// The menu for one hex: swap or remove its tiles, mark it as a place, label it, draw rivers and roads.

import { ArrowLeftRight, Eraser, MapPin, MapPinOff, Milestone, Tag, Waves } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePrompt, type MenuItem } from '../../components/ui'
import { Menu } from '../../components/ui/Menu'
import { clearLayer, markPlace, setLabel, unmarkPlace } from '../../lib/atlas/actions'
import { key, type Hex } from '../../lib/atlas/hex'
import type { TileLayer } from '../../lib/atlas/tiles'
import { go } from '../../lib/router'
import { useStore } from '../../lib/store'
import type { EdgeKind, TileMap } from '../../lib/types'
import { EdgeSidesDialog, SwapTileDialog } from './HexDialogs'
import { PlacePicker } from './PlacePicker'

type Step = 'menu' | { swap: TileLayer } | 'place' | { edge: EdgeKind } | null

/** The menu that opens on a hex when no brush is selected; its pickers are dialogs that close it when done. */
export function HexMenu({ map, at, anchor, onClose }: { map: TileMap; at: Hex; anchor: DOMRect; onClose: () => void }) {
  const [step, setStep] = useState<Step>('menu')
  const prompt = usePrompt()
  const k = key(at)
  const cell = map.cells[k]
  const place = map.places.find((p) => p.at === k)
  const label = map.labels.find((l) => l.at === k)
  const placeExists = useStore((s) => !!place && !!s.project?.entities.some((e) => e.id === place.locationId))
  const done = () => setStep(null)

  useEffect(() => {
    if (step === null && !prompt.node) onClose()
  })

  const layerItems = (layer: TileLayer): MenuItem[] =>
    cell?.[layer]
      ? [
          { label: `Swap ${layer}`, icon: <ArrowLeftRight />, run: () => setStep({ swap: layer }) },
          { label: `Remove ${layer}`, icon: <Eraser />, run: () => clearLayer(map.id, at, layer) },
        ]
      : map.unknown?.[k]?.[layer]
        ? [{ label: 'Remove unknown tile', icon: <Eraser />, run: () => clearLayer(map.id, at, layer) }]
        : []

  const items: MenuItem[] = [
    ...layerItems('terrain'),
    ...layerItems('feature'),
    ...(cell || map.unknown?.[k] ? [{ sep: true, label: '' }] : []),
    ...(place
      ? [
          ...(placeExists
            ? [{ label: 'Open in codex', icon: <MapPin />, run: () => go('codex', 'location', place.locationId) }]
            : []),
          { label: 'Remove place marker', icon: <MapPinOff />, run: () => unmarkPlace(map.id, place.locationId) },
        ]
      : [{ label: 'Mark as a place', icon: <MapPin />, run: () => setStep('place') }]),
    {
      label: label ? 'Edit label' : 'Add label',
      icon: <Tag />,
      run: async () => {
        const text = await prompt.ask(label ? 'Edit label' : 'Add label', label?.text)
        if (text !== null) setLabel(map.id, at, text)
      },
    },
    { sep: true, label: '' },
    { label: 'River on this side…', icon: <Waves />, run: () => setStep({ edge: 'river' }) },
    { label: 'Road on this side…', icon: <Milestone />, run: () => setStep({ edge: 'road' }) },
  ]

  return (
    <>
      {step === 'menu' && (
        <Menu
          x={anchor.left + anchor.width / 2}
          y={anchor.top + anchor.height / 2}
          items={items}
          onClose={() => setStep((s) => (s === 'menu' ? null : s))}
        />
      )}
      {typeof step === 'object' && step && 'swap' in step && (
        <SwapTileDialog map={map} at={at} layer={step.swap} onClose={done} />
      )}
      {step === 'place' && (
        <PlacePicker
          map={map}
          onClose={done}
          onPick={(id) => {
            markPlace(map.id, at, id)
            done()
          }}
        />
      )}
      {typeof step === 'object' && step && 'edge' in step && (
        <EdgeSidesDialog map={map} at={at} kind={step.edge} onClose={done} />
      )}
      {prompt.node}
    </>
  )
}
