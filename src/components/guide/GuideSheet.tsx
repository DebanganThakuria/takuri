import { GUIDES } from '../../lib/guides'
import { Modal } from '../ui'
import { useGuide } from './guideStore'

/** The open guide: what the screen is for, how to do the main things, and its shortcuts. */
export function GuideSheet() {
  const open = useGuide((s) => s.open)
  const close = useGuide((s) => s.close)
  if (!open) return null
  const guide = GUIDES[open]
  return (
    <Modal title={guide.title} onClose={close} width={520}>
      <div className="guide">
        <p className="guide-intro">{guide.intro}</p>
        <ol className="guide-steps">
          {guide.steps.map((step) => (
            <li key={step.title}>
              <strong>{step.title}</strong>
              <span>{step.body}</span>
            </li>
          ))}
        </ol>
        {guide.keys && (
          <>
            <h3 className="section-title">Shortcuts</h3>
            <dl className="guide-keys">
              {guide.keys.map(([keys, action]) => (
                <div key={keys}>
                  <dt>
                    <kbd className="kbd">{keys}</kbd>
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <p className="faint small guide-foot">
          Press <kbd className="kbd">?</kbd> on any screen to open its guide.
        </p>
      </div>
    </Modal>
  )
}
