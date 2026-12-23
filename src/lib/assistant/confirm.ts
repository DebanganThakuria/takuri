// Asking the writer before the assistant deletes something. The app's UI supplies the dialog.

/** What the dialog asks. */
export interface Question {
  title: string
  message: string
  confirmLabel: string
}

/** Shows the question and resolves true when the writer agrees. An aborted `signal` must close the dialog. */
type Confirm = (question: Question, signal: AbortSignal) => Promise<boolean>

/** How long the writer has to answer. */
export const CONFIRM_TIMEOUT_MS = 120_000

let confirm: Confirm | null = null

/** Lets the UI supply the dialog; `null` takes it away. */
export function setConfirm(f: Confirm | null) {
  confirm = f
}

type Answer = 'yes' | 'no' | 'unanswered' | 'cancelled' | 'unavailable'

/**
 * The writer's answer. `cancelled` when `cancel` aborted first, `unavailable` when there is no dialog to ask
 * with. The dialog is closed unless the writer answered it.
 */
export async function askWriter(question: Question, cancel?: AbortSignal): Promise<Answer> {
  if (cancel?.aborted) return 'cancelled'
  if (!confirm) return 'unavailable'
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let withdraw: (() => void) | undefined
  const withdrawn = new Promise<Answer>((resolve) => {
    const end = (answer: Answer) => {
      resolve(answer)
      controller.abort()
    }
    timer = setTimeout(end, CONFIRM_TIMEOUT_MS, 'unanswered')
    withdraw = () => end('cancelled')
    cancel?.addEventListener('abort', withdraw)
  })
  try {
    const answered = confirm(question, controller.signal).then((ok): Answer => (ok ? 'yes' : 'no'))
    return await Promise.race([withdrawn, answered])
  } finally {
    clearTimeout(timer)
    cancel?.removeEventListener('abort', withdraw!)
  }
}
