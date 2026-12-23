import { revertAnyway, useStore, type AssistantEntry } from '../../lib/store'
import { routeHref } from '../../lib/router'
import { useNow } from '../../lib/hooks'
import { relTime } from '../../lib/util'
import { Modal } from '../ui'
import { confirmAction } from '../ui/confirm'
import { ConnectionState } from './ConnectionState'

/** Takes a change back, asking first when that would overwrite something done since. */
async function revert({ id, summary }: AssistantEntry) {
  if (!useStore.getState().revertAssistant(id).conflicts.length) return
  const sure = await confirmAction('Revert anyway?', {
    message: `Some of what “${summary}” touched has changed since. Reverting puts it back as it was before. Chapter text you wrote is kept.`,
    confirmLabel: 'Revert anyway',
    tone: 'primary',
  })
  if (sure) revertAnyway(id)
}

/** The assistant's changes to the open story, newest first, each with Revert. */
function Activity() {
  const activity = useStore((s) => s.activity)
  // Keeps the relative times current.
  useNow()
  if (!activity.length)
    return <p className="muted small">Nothing yet. What the assistant changes is listed here, and can be reverted.</p>
  return (
    <ul className="activity">
      {activity.map((entry) => (
        <li key={entry.id} className={entry.reverted ? 'reverted' : undefined}>
          <div className="grow">
            <div className="activity-summary">{entry.summary}</div>
            <div className="faint tiny">{relTime(entry.at)}</div>
          </div>
          {/* Stays focusable once used, so the keyboard does not lose its place. */}
          <button
            className="btn btn-sm"
            aria-disabled={entry.reverted}
            aria-label={`${entry.reverted ? 'Reverted' : 'Revert'}: ${entry.summary}`}
            onClick={() => !entry.reverted && void revert(entry)}
          >
            {entry.reverted ? 'Reverted' : 'Revert'}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** The Assistant panel: the state of the link and what the assistant has changed. */
export function AssistantPanel({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Assistant"
      width={520}
      onClose={onClose}
      footer={
        <>
          <a className="btn btn-ghost" href={routeHref('settings', 'assistant')} onClick={onClose}>
            Assistant settings
          </a>
          <button className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <ConnectionState />
      <h3 className="section-title activity-title">Changes by the assistant</h3>
      <Activity />
    </Modal>
  )
}
