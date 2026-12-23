// This process's way to Takuri: as the hub when the port is free, otherwise as a relay, taking the port over
// when the hub goes away.

import { setTimeout as sleep } from 'node:timers/promises'
import { refused, type ToolResult } from '../../src/lib/assistant/protocol'
import { Hub, type PeerOptions } from './hub'
import { connectRelay, type Relay } from './relay'

/** How long a call waits while the bridge is between roles. Such a call has not been sent, so nothing repeats. */
const SETTLE_MS = 3000

type Peer = Hub | Relay

/** Finds and keeps a way to Takuri for as long as it is open. */
export class Bridge {
  readonly #options: PeerOptions
  readonly #log: (text: string) => void
  readonly #closing = new AbortController()
  #peer: Peer | null = null
  #waiting: (() => void)[] = []
  #problem = 'takuri-mcp is still starting. Try again in a moment.'

  constructor(options: PeerOptions, log: (text: string) => void) {
    this.#options = options
    this.#log = log
    void this.#run()
  }

  /** Passes one call on. Never rejects, and never sends a call twice. */
  async call(name: string, input: object, signal?: AbortSignal): Promise<ToolResult> {
    const peer = this.#peer ?? (await this.#nextPeer())
    return peer ? peer.call(name, input, signal) : refused(this.#problem)
  }

  /** Leaves the hub, or frees the port. */
  async close() {
    this.#closing.abort()
    await this.#peer?.close()
    this.#peer = null
  }

  #nextPeer() {
    return new Promise<Peer | null>((resolve) => {
      const answer = () => {
        clearTimeout(timer)
        resolve(this.#peer)
      }
      const timer = setTimeout(answer, SETTLE_MS)
      this.#waiting.push(answer)
    })
  }

  #use(peer: Peer, role: string) {
    this.#peer = peer
    this.#log(role)
    for (const answer of this.#waiting.splice(0)) answer()
  }

  /** One attempt at the port: as hub, else as relay until that hub goes. */
  async #connect() {
    try {
      const hub = await Hub.listen(this.#options)
      if (this.#closing.signal.aborted) return void (await hub.close())
      this.#use(hub, `listening on 127.0.0.1:${this.#options.port}`)
      return 'hub'
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err
    }
    const relay = await connectRelay(this.#options)
    if (this.#closing.signal.aborted) return void relay.close()
    this.#use(relay, 'passing calls through the takuri-mcp already running')
    await relay.closed
    this.#peer = null
    this.#log('the other takuri-mcp stopped')
  }

  async #run() {
    let failures = 0
    const { signal } = this.#closing
    while (!signal.aborted) {
      try {
        // A hub stays one until it is closed.
        if ((await this.#connect()) === 'hub') return
        failures = 0
      } catch (err) {
        const problem = (err as Error).message
        if (problem !== this.#problem) this.#log(problem)
        this.#problem = problem
        failures++
      }
      // Jitter, so that relays left without a hub do not all reach for the port at once.
      const wait = 20 + Math.random() * 230 + Math.min(failures, 20) * 250
      await sleep(wait, undefined, { signal }).catch(() => undefined)
    }
  }
}
