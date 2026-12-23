// The hub: the one takuri-mcp that holds the port. Takuri connects to it, and so do the takuri-mcp processes of
// other agents (relays), whose calls it passes on.
//
// The pairing secret is the lock. Origin and Host are checked only to turn ordinary web pages and DNS rebinding
// away early: a program on this computer can send any header, and Chrome sends the Origin "null" both for
// Takuri.html opened from disk and for a sandboxed frame on any website.

import { createServer, type IncomingMessage, type Server } from 'node:http'
import { WebSocket, WebSocketServer, type RawData } from 'ws'
import {
  HANDSHAKE_TIMEOUT_MS,
  MAX_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  RATE_LIMIT,
  isProof,
  newNonce,
  parseMessage,
  prove,
  refused,
  type ClientRole,
  type Message,
  type ToolResult,
} from '../../src/lib/assistant/protocol'
import { Calls } from './calls'

/** What the hub and relays need. */
export interface PeerOptions {
  port: number
  /** Read for every handshake, so a replaced secret counts at once. */
  loadKey: () => Promise<CryptoKey>
  /** Calls `changed` when the secret is replaced, until the returned function is called. */
  watchKey?: (changed: () => void) => () => void
  handshakeTimeoutMs?: number
  callTimeoutMs?: number
}

const NOT_CONNECTED =
  'Takuri is not connected. Ask the writer to open the story in Takuri and check Settings > Assistant.'
const RATE_LIMITED = `More than ${RATE_LIMIT.calls} calls in ${RATE_LIMIT.perMs / 1000} seconds. Wait a moment, then carry on.`
const APP_LOST =
  'Takuri disconnected while this call ran. It may or may not have been applied, so read the story before trying again.'
const APP_REPLACED =
  'Takuri was opened in another tab while this call ran. It may or may not have been applied, so read the story first.'

/** Connections still in the handshake at any one time; one more takes the place of the oldest. */
const MAX_UNPROVEN = 8
/** Handshake messages are tiny. */
const MAX_HANDSHAKE_BYTES = 1024

/** Pages Takuri may be served from: a local web server, or a file on disk. */
const APP_ORIGIN = /^(null|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/

/** Who may be asking: a page from an allowed origin is the app, a program sending none is a relay. */
function roleFor({ headers }: IncomingMessage, port: number): ClientRole | null {
  if (headers.host !== `127.0.0.1:${port}` && headers.host !== `localhost:${port}`) return null
  if (headers.origin === undefined) return 'relay'
  return APP_ORIGIN.test(headers.origin) ? 'app' : null
}

interface Connection {
  socket: WebSocket
  calls: Calls
}

/** Holds the port, lets in whoever proves the secret, and passes calls to the one Takuri connected. */
export class Hub {
  readonly #options: PeerOptions
  readonly #server: Server
  readonly #sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES })
  /** Connections still in the handshake, oldest first. */
  readonly #unproven = new Set<WebSocket>()
  #unwatch: (() => void) | undefined
  #app: Connection | null = null
  #recentCalls: number[] = []

  private constructor(options: PeerOptions) {
    this.#options = options
    const timeout = options.handshakeTimeoutMs ?? HANDSHAKE_TIMEOUT_MS
    this.#server = createServer(
      { headersTimeout: timeout, requestTimeout: timeout, connectionsCheckingInterval: 1000 },
      (_request, response) => response.writeHead(426).end(),
    )
    this.#server.maxConnections = 32
    this.#server.on('upgrade', (request, socket, head) => {
      socket.on('error', () => socket.destroy())
      const role = roleFor(request, options.port)
      if (!role) return void socket.destroy()
      this.#sockets.handleUpgrade(request, socket, head, (ws) => this.#greet(ws, role))
    })
  }

  /** Takes the port. Rejects when it cannot, with code EADDRINUSE when another process has it. */
  static listen(options: PeerOptions) {
    const hub = new Hub(options)
    return new Promise<Hub>((resolve, reject) => {
      hub.#server.once('error', reject)
      hub.#server.listen(options.port, '127.0.0.1', () => {
        hub.#server.off('error', reject)
        // Whoever came in with the old secret is let go; a program that can read the new one comes back.
        hub.#unwatch = options.watchKey?.(() => hub.#dropAll())
        resolve(hub)
      })
    })
  }

  /** Passes one call to Takuri. Never rejects. */
  call(name: string, input: object, signal?: AbortSignal): Promise<ToolResult> {
    const app = this.#app
    if (app?.socket.readyState !== WebSocket.OPEN) return Promise.resolve(refused(NOT_CONNECTED))
    const since = Date.now() - RATE_LIMIT.perMs
    this.#recentCalls = this.#recentCalls.filter((at) => at > since)
    if (this.#recentCalls.length >= RATE_LIMIT.calls) return Promise.resolve(refused(RATE_LIMITED))
    this.#recentCalls.push(Date.now())
    return app.calls.make(name, input, signal)
  }

  #dropAll() {
    for (const socket of this.#sockets.clients) socket.terminate()
  }

  /** Drops every connection and frees the port. */
  close() {
    this.#unwatch?.()
    this.#dropAll()
    this.#server.closeAllConnections()
    return new Promise<void>((resolve) => void this.#server.close(() => resolve()))
  }

  /**
   * Runs the hub's half of the handshake, then admits the connection. Anything out of place ends it without a
   * word about why.
   */
  #greet(socket: WebSocket, role: ClientRole) {
    // The newest is let in, so that one which holds handshakes open cannot keep Takuri out.
    if (this.#unproven.size >= MAX_UNPROVEN) {
      const [oldest] = this.#unproven
      this.#unproven.delete(oldest)
      oldest.terminate()
    }
    this.#unproven.add(socket)
    let nonces: { client: string; hub: string; key: CryptoKey } | null = null
    const timer = setTimeout(() => socket.terminate(), this.#options.handshakeTimeoutMs ?? HANDSHAKE_TIMEOUT_MS)
    /** Out of the handshake, whether admitted or gone. */
    const leave = () => {
      clearTimeout(timer)
      this.#unproven.delete(socket)
    }
    socket.on('error', () => socket.terminate())
    socket.on('close', leave)

    const step = async (data: RawData) => {
      const text = (data as Buffer).length <= MAX_HANDSHAKE_BYTES ? String(data) : ''
      const message = parseMessage(text)
      if (!nonces && message?.type === 'hello' && message.role === role) {
        if (message.version !== PROTOCOL_VERSION) {
          socket.send(JSON.stringify({ type: 'unsupported', version: PROTOCOL_VERSION } satisfies Message))
          return socket.close()
        }
        nonces = { client: message.nonce, hub: newNonce(), key: await this.#options.loadKey() }
        const proof = await prove(nonces.key, 'bridge', nonces.client, nonces.hub)
        const challenge: Message = { type: 'challenge', version: PROTOCOL_VERSION, nonce: nonces.hub, proof }
        return socket.send(JSON.stringify(challenge))
      }
      if (
        nonces &&
        message?.type === 'proof' &&
        (await isProof(nonces.key, message.proof, role, nonces.client, nonces.hub))
      ) {
        if (socket.readyState !== WebSocket.OPEN) return
        leave()
        socket.off('message', onMessage)
        if (role === 'app') this.#admitApp(socket)
        else this.#admitRelay(socket)
        return socket.send(JSON.stringify({ type: 'welcome' } satisfies Message))
      }
      socket.terminate()
    }
    // One message at a time, in the order they came.
    let last = Promise.resolve<unknown>(undefined)
    const onMessage = (data: RawData) => {
      last = last.then(() => step(data)).catch(() => socket.terminate())
    }
    socket.on('message', onMessage)
  }

  /** Makes `socket` the app, telling the one before it that it was replaced. */
  #admitApp(socket: WebSocket) {
    const previous = this.#app
    const calls = new Calls((text) => socket.send(text), this.#options.callTimeoutMs)
    this.#app = { socket, calls }
    if (previous) {
      previous.socket.send(JSON.stringify({ type: 'replaced' } satisfies Message))
      previous.socket.close()
      previous.calls.failAll(APP_REPLACED)
    }
    socket.on('message', (data) => {
      const message = parseMessage(String(data))
      if (message?.type !== 'result') return socket.terminate()
      calls.settle(message.id, message.result)
    })
    socket.on('close', () => {
      calls.failAll(APP_LOST)
      if (this.#app?.socket === socket) this.#app = null
    })
  }

  /** Passes on the calls of another takuri-mcp, dropping them when it goes. */
  #admitRelay(socket: WebSocket) {
    const running = new Map<number, AbortController>()
    socket.on('message', (data) => {
      const message = parseMessage(String(data))
      if (message?.type === 'cancel') return running.get(message.id)?.abort()
      if (message?.type !== 'call') return socket.terminate()
      const { id, name, input } = message
      const controller = new AbortController()
      running.set(id, controller)
      void this.call(name, input, controller.signal).then((result) => {
        running.delete(id)
        if (socket.readyState === WebSocket.OPEN)
          socket.send(JSON.stringify({ type: 'result', id, result } satisfies Message))
      })
    })
    socket.on('close', () => {
      for (const controller of running.values()) controller.abort()
    })
  }
}
