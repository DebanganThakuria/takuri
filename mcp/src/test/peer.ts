// A stand-in for whoever connects to the hub, saying exactly what a test tells it to.

import { createServer } from 'node:net'
import { WebSocket, type ClientOptions } from 'ws'
import {
  clientHandshake,
  importKey,
  newCode,
  parseMessage,
  readCode,
  type ClientRole,
  type Message,
} from '../../../src/lib/assistant/protocol'

/** The origin of a local development server, which the hub lets in. */
export const ORIGIN = 'http://localhost:5173'

/** A port nobody is listening on. */
export function freePort() {
  return new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })
}

/** A new secret's key. */
export const newKey = () => importKey(readCode(newCode())!)

/** One connection to the hub. */
export class Peer {
  readonly socket: WebSocket
  /** Resolves when the connection ends, or could not be made. */
  readonly closed: Promise<void>
  readonly #arrived: (Message | null)[] = []
  #waiting: (() => void) | null = null

  constructor(port: number, options: ClientOptions = { origin: ORIGIN }) {
    this.socket = new WebSocket(`ws://127.0.0.1:${port}`, options)
    this.closed = new Promise((resolve) => void this.socket.once('close', () => resolve()))
    this.socket.on('error', () => undefined)
    this.socket.on('message', (data) => {
      this.#arrived.push(parseMessage(String(data)))
      this.#waiting?.()
    })
  }

  /** Whether the connection was made. */
  opened() {
    return new Promise<boolean>((resolve) => {
      this.socket.once('open', () => resolve(true))
      this.socket.once('close', () => resolve(false))
    })
  }

  send(message: Message | object | string) {
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message))
  }

  /** The next message from the hub; rejects when the connection ends first. */
  async next<T extends Message['type']>(type: T): Promise<Extract<Message, { type: T }>> {
    while (!this.#arrived.length) {
      const arrival = new Promise<void>((resolve) => void (this.#waiting = resolve))
      await Promise.race([arrival, this.closed])
      if (!this.#arrived.length && this.socket.readyState === WebSocket.CLOSED) throw new Error('closed')
    }
    const message = this.#arrived.shift()
    if (message?.type !== type) throw new Error(`expected ${type}, got ${JSON.stringify(message)}`)
    return message as Extract<Message, { type: T }>
  }
}

/** A connection that has proved the secret. */
export async function join(port: number, key: CryptoKey, role: ClientRole = 'app') {
  const peer = new Peer(port, role === 'app' ? { origin: ORIGIN } : {})
  const handshake = clientHandshake(role, key)
  if (!(await peer.opened())) throw new Error('could not connect')
  peer.send(handshake.hello)
  const step = await handshake.answer(await peer.next('challenge'))
  if (!('send' in step)) throw new Error(`handshake: ${JSON.stringify(step)}`)
  peer.send(step.send)
  await peer.next('welcome')
  return peer
}
