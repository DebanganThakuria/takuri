import { useEffect } from 'react'
import { askUnprompted } from '../components/ui'
import { setConfirm } from '../lib/assistant/confirm'
import { restorePairing } from '../lib/assistant/connection'
import { useStore } from '../lib/store'

/**
 * Gives the assistant's deletes the app's confirmation dialog, and reconnects a paired browser once the app has
 * started.
 */
export function useAssistant() {
  const ready = useStore((s) => s.ready)
  useEffect(() => {
    setConfirm(({ title, message, confirmLabel }, signal) => askUnprompted(title, { message, confirmLabel }, signal))
    return () => setConfirm(null)
  }, [])
  useEffect(() => {
    if (ready) void restorePairing()
  }, [ready])
}
