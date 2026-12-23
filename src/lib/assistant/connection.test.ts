import { clear } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openSample, project } from '../../test/assistant'
import { useStore } from '../store'
import { setConfirm } from './confirm'
import { connect, disconnect, forget, pair, restorePairing, useConnection } from './connection'
import { PROTOCOL_VERSION, importKey, isProof, newCode, newNonce, prove, readCode, type Message } from './protocol'

/** Stands in for the browser's socket: the test reads what the app sends and speaks for the hub. */
class FakeSocket extends EventTarget {
  static made: FakeSocket[] = []
  readonly url: string
  sent: Message[] = []
  closed = false

  constructor(url: string) {
    super()
    this.url = url
    FakeSocket.made.push(this)
  }
  send(text: string) {
    this.sent.push(JSON.parse(text) as Message)
  }
  close() {
    if (this.closed) return
    this.closed = true
    this.dispatchEvent(new Event('close'))
  }
  receive(message: Message | object) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }))
  }
  /** The next message of `type` the app sends. */
  async next<T extends Message['type']>(type: T) {
    const found = () => this.sent.find((m): m is Extract<Message, { type: T }> => m.type === type)
    await vi.waitFor(() => expect(found()).toBeDefined())
    return this.sent.splice(this.sent.indexOf(found()!), 1)[0] as Extract<Message, { type: T }>
  }
}

/** Fakes only timeouts: the in-memory IndexedDB runs on setImmediate. */
const fakeTimeouts = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

const code = newCode()
const hubKey = () => importKey(readCode(code)!)
const status = () => useConnection.getState().status
const socket = () => FakeSocket.made.at(-1)!
const reaches = (wanted: string) => vi.waitFor(() => expect(status()).toBe(wanted))

/** Answers the app's hello as the hub holding `key`, and returns its socket once the app is connected. */
async function accept(key?: CryptoKey) {
  const hub = key ?? (await hubKey())
  const ws = socket()
  ws.dispatchEvent(new Event('open'))
  const hello = await ws.next('hello')
  const nonce = newNonce()
  const proof = await prove(hub, 'bridge', hello.nonce, nonce)
  ws.receive({ type: 'challenge', version: PROTOCOL_VERSION, nonce, proof })
  const answer = await ws.next('proof')
  expect(await isProof(hub, answer.proof, 'app', hello.nonce, nonce)).toBe(true)
  ws.receive({ type: 'welcome' })
  await reaches('connected')
  return ws
}

beforeEach(async () => {
  vi.stubGlobal('WebSocket', FakeSocket)
  openSample()
})
afterEach(async () => {
  vi.useRealTimers()
  await forget()
  await clear()
  setConfirm(null)
  FakeSocket.made = []
  vi.unstubAllGlobals()
})

const changeCall = (id: number, name: string, input: object): Message => ({
  type: 'call',
  id,
  name,
  input: { storyId: project().id, ...input },
})

describe('pairing', () => {
  it('connects nothing before the writer pairs', async () => {
    await restorePairing()
    await connect()
    expect(FakeSocket.made).toEqual([])
    expect(useConnection.getState()).toMatchObject({ status: 'off', paired: false })
  })

  it('refuses text that is not a code', async () => {
    expect(await pair('not a code')).toBe(false)
    expect(FakeSocket.made).toEqual([])
    expect(useConnection.getState().paired).toBe(false)
  })

  it('connects to takuri-mcp on this computer and proves the code', async () => {
    expect(await pair(code)).toBe(true)
    expect(socket().url).toBe('ws://127.0.0.1:47800')
    expect(status()).toBe('connecting')
    await accept()
    expect(useConnection.getState().paired).toBe(true)
  })

  it('stops at a hub that does not know the code, telling it nothing', async () => {
    fakeTimeouts()
    await pair(newCode())
    const ws = socket()
    ws.dispatchEvent(new Event('open'))
    const hello = await ws.next('hello')
    const nonce = newNonce()
    const proof = await prove(await hubKey(), 'bridge', hello.nonce, nonce)
    ws.receive({ type: 'challenge', version: PROTOCOL_VERSION, nonce, proof })
    await reaches('wrong-code')
    expect(ws.sent).toEqual([])
    expect(ws.closed).toBe(true)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(FakeSocket.made).toHaveLength(1)
  })

  it.each([
    [PROTOCOL_VERSION + 1, 'takuri'],
    [0, 'takuri-mcp'],
  ])('says which side is older when the hub speaks version %i', async (version, outdated) => {
    await pair(code)
    socket().dispatchEvent(new Event('open'))
    await socket().next('hello')
    socket().receive({ type: 'unsupported', version })
    await reaches('version-mismatch')
    expect(useConnection.getState().outdated).toBe(outdated)
  })
})

describe('keeping the link', () => {
  it('tries again with growing pauses, up to 30 seconds', async () => {
    fakeTimeouts()
    await pair(code)
    for (const pause of [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]) {
      const made = FakeSocket.made.length
      socket().close()
      await vi.advanceTimersByTimeAsync(pause - 1)
      expect(FakeSocket.made).toHaveLength(made)
      await vi.advanceTimersByTimeAsync(1)
      expect(FakeSocket.made).toHaveLength(made + 1)
    }
    expect(status()).toBe('connecting')
  })

  it('tries at once when the writer looks at the tab again', async () => {
    await pair(code)
    socket().close()
    window.dispatchEvent(new Event('focus'))
    expect(FakeSocket.made).toHaveLength(2)
  })

  it('gives up on a hub that does not finish the handshake', async () => {
    fakeTimeouts()
    await pair(code)
    await vi.advanceTimersByTimeAsync(5000)
    expect(FakeSocket.made[0].closed).toBe(true)
  })

  it('does not fight a newer tab for the link', async () => {
    fakeTimeouts()
    await pair(code)
    const ws = await accept()
    ws.receive({ type: 'replaced' })
    await reaches('replaced')
    ws.close()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(FakeSocket.made).toHaveLength(1)
    await connect()
    await accept()
  })

  it('stays disconnected when told to, and connects again when asked', async () => {
    await pair(code)
    const ws = await accept()
    await disconnect()
    expect(ws.closed).toBe(true)
    expect(useConnection.getState()).toMatchObject({ status: 'off', paired: true })
    expect(FakeSocket.made).toHaveLength(1)
    await connect()
    await accept()
  })

  it('forgets the pairing', async () => {
    await pair(code)
    await forget()
    expect(useConnection.getState()).toMatchObject({ status: 'off', paired: false })
    await restorePairing()
    await connect()
    expect(FakeSocket.made).toHaveLength(1)
  })

  it('keeps the code only as a key that cannot be read back', async () => {
    const { get } = await import('idb-keyval')
    await pair(code)
    const stored = (await get('takuri:assistant')) as { key: CryptoKey }
    expect(stored.key.extractable).toBe(false)
    expect(JSON.stringify(stored)).not.toContain(code.slice(0, 4))
  })
})

describe('calls', () => {
  it('runs a call and sends back its result, showing that it is working', async () => {
    await pair(code)
    const ws = await accept()
    const seen: string[] = []
    const unsubscribe = useConnection.subscribe((s) => seen.push(s.status))
    ws.receive(changeCall(7, 'save_entry', { kind: 'lore', name: 'The Ash' }))
    const { id, result } = await ws.next('result')
    unsubscribe()
    expect([id, result.ok]).toEqual([7, true])
    expect(seen).toEqual(['working', 'connected'])
    expect(useStore.getState().activity[0].summary).toContain('The Ash')
  })

  it.each(['the call is cancelled', 'the connection drops'])('closes a delete’s question when %s', async (when) => {
    await pair(code)
    const ws = await accept()
    let question: AbortSignal | undefined
    setConfirm((_q, signal) => {
      question = signal
      return new Promise(() => undefined)
    })
    const before = project()
    ws.receive(changeCall(1, 'delete_item', { type: 'entry', id: before.entities[0].id }))
    await vi.waitFor(() => expect(question).toBeDefined())
    if (when === 'the call is cancelled') ws.receive({ type: 'cancel', id: 1 })
    else ws.close()
    await vi.waitFor(() => expect(question!.aborted).toBe(true))
    expect(project()).toBe(before)
    expect(ws.sent).toEqual([])
  })

  it('drops a connection that sends anything else', async () => {
    await pair(code)
    const ws = await accept()
    ws.receive({ type: 'shout' })
    await vi.waitFor(() => expect(ws.closed).toBe(true))
  })
})
