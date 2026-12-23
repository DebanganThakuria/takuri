import { useRef, useState } from 'react'
import { Bot } from 'lucide-react'
import { useConnection } from '../../lib/assistant/connection'
import { AssistantPanel } from './AssistantPanel'
import { describeConnection } from './status'
import '../../styles/assistant.css'

/** The rail's sign of the assistant, shown once paired; opens the Assistant panel. */
export function AssistantIndicator() {
  const connection = useConnection()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  if (!connection.paired) return null
  const title = `Assistant: ${describeConnection(connection).label}`
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  return (
    <>
      <button
        ref={button}
        className="rail-item assistant-rail"
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Bot />
        <span className="assistant-dot" data-status={connection.status} aria-hidden="true" />
        <span>Assistant</span>
      </button>
      {open && <AssistantPanel onClose={close} />}
    </>
  )
}
