import { Info } from 'lucide-react'
import { GUIDES, type GuideId } from '../../lib/guides'
import { useGuide } from './guideStore'

/** The ⓘ button next to a screen's title; opens that screen's guide. */
export function GuideButton({ id }: { id: GuideId }) {
  const show = useGuide((s) => s.show)
  return (
    <button
      className="icon-btn guide-btn"
      onClick={() => show(id)}
      aria-label={`How ${GUIDES[id].title.toLowerCase()} works`}
      title="How this works (?)"
    >
      <Info />
    </button>
  )
}
