import type { ReactNode } from 'react'
import { create } from 'zustand'

/** A confirmation waiting for an answer. */
interface ConfirmRequest {
  title: string
  message?: ReactNode
  confirmLabel: string
  /** 'primary' for a confirmation that removes nothing. */
  tone?: 'danger' | 'primary'
  resolve: (ok: boolean) => void
}

/** The one pending confirmation, rendered by ConfirmHost. */
export const useConfirmStore = create<{ req: ConfirmRequest | null }>(() => ({ req: null }))

/**
 * Ask before deleting. Resolves true only if the person confirms. Every
 * destructive action in the app goes through this.
 */
export function confirmAction(
  title: string,
  opts: { message?: ReactNode; confirmLabel?: string; tone?: 'danger' | 'primary' } = {},
): Promise<boolean> {
  const prev = useConfirmStore.getState().req
  prev?.resolve(false)
  return new Promise((resolve) => {
    useConfirmStore.setState({
      req: { title, message: opts.message, confirmLabel: opts.confirmLabel ?? 'Delete', tone: opts.tone, resolve },
    })
  })
}

/** Answers the pending confirmation, if any, and clears it. */
export function settleConfirm(ok: boolean) {
  useConfirmStore.getState().req?.resolve(ok)
  useConfirmStore.setState({ req: null })
}
