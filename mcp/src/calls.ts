// Calls sent to the other end of a socket and still waiting for their result.

import { CALL_TIMEOUT_MS, refused, tooLarge, type Message, type ToolResult } from '../../src/lib/assistant/protocol'

const CANCELLED = 'The call was cancelled. It may or may not have been applied, so read the story before trying again.'
const TIMED_OUT = 'Takuri did not answer in time. It may or may not have been applied, so read the story first.'
const TOO_LARGE = 'That call is larger than 4 MB. Send it in smaller parts.'

/** The calls made over one connection, each answered once: by its result, a time-out or the loss of the peer. */
export class Calls {
  readonly #send: (text: string) => void
  readonly #timeoutMs: number
  readonly #waiting = new Map<number, (result: ToolResult) => void>()
  #lastId = 0

  constructor(send: (text: string) => void, timeoutMs = CALL_TIMEOUT_MS) {
    this.#send = send
    this.#timeoutMs = timeoutMs
  }

  /** Sends one call. Giving up, on `signal` or in time, tells the peer to drop it. Never rejects. */
  make(name: string, input: object, signal?: AbortSignal): Promise<ToolResult> {
    if (signal?.aborted) return Promise.resolve(refused(CANCELLED))
    const id = ++this.#lastId
    const text = JSON.stringify({ type: 'call', id, name, input } satisfies Message)
    if (tooLarge(text)) return Promise.resolve(refused(TOO_LARGE))
    return new Promise((resolve) => {
      const finish = (result: ToolResult) => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', cancel)
        this.#waiting.delete(id)
        resolve(result)
      }
      const giveUp = (reason: string) => {
        this.#send(JSON.stringify({ type: 'cancel', id } satisfies Message))
        finish(refused(reason))
      }
      const cancel = () => giveUp(CANCELLED)
      const timer = setTimeout(() => giveUp(TIMED_OUT), this.#timeoutMs)
      signal?.addEventListener('abort', cancel)
      this.#waiting.set(id, finish)
      this.#send(text)
    })
  }

  /** Delivers the result of a call; one already given up on is ignored. */
  settle(id: number, result: ToolResult) {
    this.#waiting.get(id)?.(result)
  }

  /** Answers every waiting call with `reason`: the peer is gone, and nothing is sent again. */
  failAll(reason: string) {
    for (const finish of this.#waiting.values()) finish(refused(reason))
  }
}
