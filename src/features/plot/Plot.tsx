import { routeHref } from '../../lib/router'
import { Arcs } from './Arcs'
import { Outline } from './Outline'
import { Plants } from './Plants'
import '../../styles/plot.css'
import { GuideButton } from '../../components/guide/GuideButton'

type Tab = 'outline' | 'arcs' | 'plants'

/** The plot screen: outline, arcs, or plants and payoffs, chosen by tab. */
export function Plot({ tab }: { tab?: string }) {
  const t: Tab = tab === 'arcs' || tab === 'plants' ? tab : 'outline'
  return (
    <div className="page">
      <div className="page-inner plot">
        <header className="page-head">
          <div className="grow">
            <div className="title-row">
              <h1 className="display page-title">Plot</h1>
              <GuideButton id="plot" />
            </div>
            <p className="muted page-sub">
              {t === 'outline' && 'Every chapter at a glance. Edit synopses, set status, drag to reorder.'}
              {t === 'arcs' && 'Story arcs across chapters. Each beat sits where it happens.'}
              {t === 'plants' && 'Foreshadowing you planted, and whether it has paid off yet.'}
            </p>
          </div>
          <div className="seg">
            <a href={routeHref('plot')} className={t === 'outline' ? 'on seg-link' : 'seg-link'}>
              Outline
            </a>
            <a href={routeHref('plot', 'arcs')} className={t === 'arcs' ? 'on seg-link' : 'seg-link'}>
              Arcs
            </a>
            <a href={routeHref('plot', 'plants')} className={t === 'plants' ? 'on seg-link' : 'seg-link'}>
              Plants & payoffs
            </a>
          </div>
        </header>
        {t === 'outline' && <Outline />}
        {t === 'arcs' && <Arcs />}
        {t === 'plants' && <Plants />}
      </div>
    </div>
  )
}
