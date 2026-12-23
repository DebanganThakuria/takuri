import { connect, disconnect, useConnection, type ConnectionStatus } from '../../lib/assistant/connection'
import { describeConnection } from './status'
import '../../styles/assistant.css'

/** What the button does in each state: its label, and whether it ends the link rather than starting it. */
const ACTIONS: Record<ConnectionStatus, { label: string; ends?: true }> = {
  off: { label: 'Connect' },
  connecting: { label: 'Disconnect', ends: true },
  connected: { label: 'Disconnect', ends: true },
  working: { label: 'Disconnect', ends: true },
  replaced: { label: 'Use this tab' },
  'wrong-code': { label: 'Try again' },
  'version-mismatch': { label: 'Try again' },
}

/** The state of the link in words, what to do about it, and the button that does it (once paired). */
export function ConnectionState() {
  const connection = useConnection()
  const { label, advice } = describeConnection(connection)
  const action = ACTIONS[connection.status]
  return (
    <div className="assistant-state">
      <span className="assistant-dot" data-status={connection.status} aria-hidden="true" />
      <div className="grow" role="status">
        <strong>{label}</strong>
        <div className="muted small">{advice}</div>
      </div>
      {connection.paired && (
        <button
          className={`btn btn-sm ${action.ends ? '' : 'btn-primary'}`}
          onClick={() => void (action.ends ? disconnect() : connect())}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
