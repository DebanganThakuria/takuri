import type { ReactNode } from 'react'
import { create } from 'zustand'

/** A confirmation waiting for an answer. */
export interface ConfirmRequest {
  id: number
  title: string
  message?: ReactNode
  confirmLabel: string
  /** 'primary' for a confirmation that removes nothing. */
  tone?: 'danger' | 'primary'
  /** The writer did not ask for this dialog, so it must not be answered by a key or click meant for something else. */
  unprompted: boolean
  resolve: (ok: boolean) => void
}

/** What a caller says about a confirmation. */
interface ConfirmOptions {
  message?: ReactNode
  confirmLabel?: string
  tone?: 'danger' | 'primary'
}

/** The confirmation on screen, rendered by ConfirmHost, and those waiting for their turn. */
export const useConfirmStore = create<{ req: ConfirmRequest | null; waiting: ConfirmRequest[] }>(() => ({
  req: null,
  waiting: [],
}))

let lastId = 0

const request = (title: string, opts: ConfirmOptions, unprompted: boolean, resolve: ConfirmRequest['resolve']) => ({
  id: ++lastId,
  title,
  message: opts.message,
  confirmLabel: opts.confirmLabel ?? 'Delete',
  tone: opts.tone,
  unprompted,
  resolve,
})

/**
 * Ask before deleting. Resolves true only if the person confirms. Every
 * destructive action in the app goes through this. An unprompted question on
 * screen steps aside and comes back afterwards.
 */
export function confirmAction(title: string, opts: ConfirmOptions = {}): Promise<boolean> {
  const { req, waiting } = useConfirmStore.getState()
  if (req && !req.unprompted) req.resolve(false)
  return new Promise((resolve) => {
    useConfirmStore.setState({
      req: request(title, opts, false, resolve),
      waiting: req?.unprompted ? [req, ...waiting] : waiting,
    })
  })
}

/**
 * Asks something the writer did not start, after any dialog already open. Aborting `signal` withdraws the
 * question and resolves false.
 */
export function askUnprompted(title: string, opts: ConfirmOptions, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  return new Promise((resolve) => {
    const asked = request(title, opts, true, resolve)
    signal.addEventListener('abort', () => {
      const { req, waiting } = useConfirmStore.getState()
      if (req?.id === asked.id) settleConfirm(false)
      else useConfirmStore.setState({ waiting: waiting.filter((x) => x.id !== asked.id) })
      resolve(false)
    })
    const { req, waiting } = useConfirmStore.getState()
    useConfirmStore.setState(req ? { waiting: [...waiting, asked] } : { req: asked })
  })
}

/** Answers the confirmation on screen, if any, and shows the next one waiting. */
export function settleConfirm(ok: boolean) {
  const { req, waiting } = useConfirmStore.getState()
  req?.resolve(ok)
  const [next = null, ...rest] = waiting
  useConfirmStore.setState({ req: next, waiting: rest })
}
