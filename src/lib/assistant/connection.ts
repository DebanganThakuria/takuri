// The app's side of the link to takuri-mcp. Nothing connects until the writer pairs. From then on the app keeps
// trying while the tab is open, unless the writer disconnects, another tab takes over, or the two cannot agree
// (a wrong code or another version). Calls go to the tool registry.

import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval'
import { create } from 'zustand'
import {
  HANDSHAKE_TIMEOUT_MS,
  PORT,
  PROTOCOL_VERSION,
  clientHandshake,
  importKey,
  parseMessage,
  readCode,
  tooLarge,
  type Message,
  type ToolResult,
} from './protocol'
import { callTool } from './registry'

/** Where the link stands. `connecting` covers waiting for takuri-mcp to start. */
export type ConnectionStatus =
  'off' | 'connecting' | 'connected' | 'working' | 'replaced' | 'wrong-code' | 'version-mismatch'

/** What the screens show. */
export interface Connection {
  status: ConnectionStatus
  /** A pairing code is stored in this browser. */
  paired: boolean
  /** With `version-mismatch`, which side is the older one. */
  outdated?: 'takuri' | 'takuri-mcp'
}

/** The state of the link, for the screens to show. */
export const useConnection = create<Connection>(() => ({ status: 'off', paired: false }))

/** What is remembered between visits. The key proves the secret but cannot give it away. */
interface Pairing {
  key: CryptoKey
  /** The writer disconnected, and has not connected since. */
  off: boolean
}

const PAIRING_KEY = 'takuri:assistant'
const FIRST_RETRY_MS = 1000
const LAST_RETRY_MS = 30_000
const TOO_LARGE = 'The result is larger than 4 MB. Ask for less, with a cursor or a narrower filter.'

let port = PORT
let pairing: Pairing | null = null
let socket: WebSocket | null = null
let retry: ReturnType<typeof setTimeout> | undefined
let delay = FIRST_RETRY_MS

const show = (status: ConnectionStatus, outdated?: Connection['outdated']) =>
  useConnection.setState({ status, outdated })

/** Ends the link, or the wait for it, and shows `status`. */
function stop(status: ConnectionStatus, outdated?: Connection['outdated']) {
  clearTimeout(retry)
  retry = undefined
  const current = socket
  // Forgotten first, so that its closing is not taken for a loss to recover from.
  socket = null
  current?.close()
  show(status, outdated)
}

/** One connection: the handshake, then calls until it closes. */
function open(key: CryptoKey) {
  clearTimeout(retry)
  retry = undefined
  show('connecting')
  const ws = new WebSocket(`ws://127.0.0.1:${port}`)
  socket = ws
  const handshake = clientHandshake('app', key)
  const running = new Map<number, AbortController>()
  let ready = false
  const timer = setTimeout(() => ws.close(), HANDSHAKE_TIMEOUT_MS)
  const send = (message: Message) => ws.send(JSON.stringify(message))

  async function greet(message: Message | null) {
    const step = await handshake.answer(message)
    if (socket !== ws) return
    if ('send' in step) return send(step.send)
    if ('done' in step) {
      ready = true
      clearTimeout(timer)
      delay = FIRST_RETRY_MS
      return show('connected')
    }
    if (step.failed === 'code') return stop('wrong-code')
    if (step.failed === 'version')
      return stop('version-mismatch', step.theirs > PROTOCOL_VERSION ? 'takuri' : 'takuri-mcp')
    ws.close()
  }

  async function answer({ id, name, input }: Extract<Message, { type: 'call' }>) {
    const controller = new AbortController()
    running.set(id, controller)
    show('working')
    let result: ToolResult = await callTool(name, input, controller.signal)
    running.delete(id)
    if (socket !== ws) return
    if (!running.size) show('connected')
    if (controller.signal.aborted) return
    if (tooLarge(JSON.stringify(result))) result = { ok: false, error: TOO_LARGE }
    send({ type: 'result', id, result })
  }

  function receive(message: Message | null) {
    if (message?.type === 'call') void answer(message)
    else if (message?.type === 'cancel') running.get(message.id)?.abort()
    else if (message?.type === 'replaced') stop('replaced')
    else ws.close()
  }

  // One message at a time: the handshake is not instant, and the first call may follow the welcome closely.
  let last = Promise.resolve()
  ws.addEventListener('open', () => send(handshake.hello))
  ws.addEventListener('message', ({ data }) => {
    const message = parseMessage(String(data))
    last = last
      .then(() => {
        if (socket === ws) return ready ? receive(message) : greet(message)
      })
      .catch(() => ws.close())
  })
  ws.addEventListener('close', () => {
    clearTimeout(timer)
    // Whoever asked can no longer be answered, so nothing more is done for them.
    for (const controller of running.values()) controller.abort()
    if (socket !== ws) return
    socket = null
    show('connecting')
    retry = setTimeout(() => open(key), delay)
    delay = Math.min(delay * 2, LAST_RETRY_MS)
  })
}

/** Starts again from the first retry, ending any connection there is. */
function start(key: CryptoKey) {
  stop('connecting')
  delay = FIRST_RETRY_MS
  open(key)
}

/** Connects again if this browser was paired and not disconnected. Call once the app has started. */
export async function restorePairing() {
  if (pairing) return
  const stored = (await idbGet(PAIRING_KEY)) as Pairing | undefined
  if (!stored || pairing) return
  pairing = stored
  useConnection.setState({ paired: true })
  if (!stored.off) start(stored.key)
}

/** Stores the pairing code and connects. False when `code` is not a pairing code. */
export async function pair(code: string) {
  const secret = readCode(code)
  if (!secret) return false
  pairing = { key: await importKey(secret), off: false }
  useConnection.setState({ paired: true })
  start(pairing.key)
  await idbSet(PAIRING_KEY, pairing)
  return true
}

/** Connects a paired browser, taking over from another tab if one is connected. */
export async function connect() {
  if (!pairing) return
  pairing.off = false
  start(pairing.key)
  await idbSet(PAIRING_KEY, pairing)
}

/** Disconnects until the writer connects again, on this visit and the next. */
export async function disconnect() {
  if (!pairing) return
  pairing.off = true
  stop('off')
  await idbSet(PAIRING_KEY, pairing)
}

/** Disconnects and removes the pairing from this browser. */
export async function forget() {
  pairing = null
  stop('off')
  useConnection.setState({ paired: false })
  await idbDel(PAIRING_KEY)
}

/** Points development builds at a test's takuri-mcp. A built app's security policy allows only `PORT`. */
export function setTestPort(testPort: number) {
  port = testPort
}

// A tab in the background retries rarely; looking at it again tries at once.
if (typeof window !== 'undefined')
  window.addEventListener('focus', () => {
    if (retry !== undefined && pairing) start(pairing.key)
  })
