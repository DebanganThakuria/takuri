// @vitest-environment node
import { request } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION, clientHandshake, newNonce, prove } from '../../src/lib/assistant/protocol'
import { Hub, type PeerOptions } from './hub'
import { Peer, freePort, join, newKey } from './test/peer'

let hub: Hub
let port: number
let key: CryptoKey

async function listen(options: Partial<PeerOptions> = {}) {
  await hub?.close()
  port = await freePort()
  hub = await Hub.listen({ port, loadKey: async () => key, ...options })
}

beforeEach(async () => {
  key = await newKey()
  await listen()
})
afterEach(() => hub.close())

/** An opened connection that has sent its hello; the handshake is the test's to carry on. */
async function greet(role: 'app' | 'relay' = 'app', nonce = newNonce()) {
  const peer = new Peer(port)
  await peer.opened()
  peer.send({ type: 'hello', version: PROTOCOL_VERSION, role, nonce })
  return { peer, nonce }
}

/** The status the hub answers an upgrade request with, or null when it just hangs up. */
function upgrade(headers: Record<string, string>) {
  return new Promise<number | null>((resolve) => {
    const req = request({
      port,
      host: '127.0.0.1',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': Buffer.alloc(16).toString('base64'),
        ...headers,
      },
    })
    req.on('upgrade', (response, socket) => {
      socket.destroy()
      resolve(response.statusCode!)
    })
    req.on('response', (response) => resolve(response.statusCode!))
    req.on('error', () => resolve(null))
    req.end()
  })
}

describe('who may knock', () => {
  it.each(['null', 'http://localhost', 'http://localhost:5173', 'http://127.0.0.1:8080'])(
    'takes a page from %s',
    async (origin) => expect(await upgrade({ Origin: origin })).toBe(101),
  )

  it.each(['https://example.com', 'http://localhost.example.com', 'https://localhost', 'file://', ''])(
    'turns away a page from "%s"',
    async (origin) => expect(await upgrade({ Origin: origin })).toBeNull(),
  )

  it('takes localhost and 127.0.0.1 as the host, and nothing else', async () => {
    expect(await upgrade({ Host: `localhost:${port}` })).toBe(101)
    expect(await upgrade({ Host: `rebound.example.com:${port}` })).toBeNull()
    expect(await upgrade({ Host: '127.0.0.1' })).toBeNull()
  })

  it('does not serve plain requests', async () => {
    expect((await fetch(`http://127.0.0.1:${port}/`)).status).toBe(426)
  })

  it('keeps eight handshakes at most, letting the oldest go for a new one', async () => {
    const waiting: Peer[] = []
    for (let i = 0; i < 8; i++) {
      waiting.push(new Peer(port))
      await waiting[i].opened()
    }
    // However many hold on, the app still gets in.
    await expect(join(port, key)).resolves.toBeInstanceOf(Peer)
    await waiting[0].closed
    expect(waiting.slice(1).map((p) => p.socket.readyState)).toEqual(Array(7).fill(WebSocket.OPEN))
  })
})

describe('the handshake', () => {
  it('lets in an app and a relay that know the secret', async () => {
    await expect(join(port, key, 'app')).resolves.toBeInstanceOf(Peer)
    await expect(join(port, key, 'relay')).resolves.toBeInstanceOf(Peer)
  })

  it('proves the secret first, so the app can tell an impostor', async () => {
    const handshake = clientHandshake('app', await newKey())
    const peer = new Peer(port)
    await peer.opened()
    peer.send(handshake.hello)
    expect(await handshake.answer(await peer.next('challenge'))).toEqual({ failed: 'code' })
  })

  it('closes on a wrong secret, saying nothing', async () => {
    const { peer, nonce } = await greet()
    const challenge = await peer.next('challenge')
    peer.send({ type: 'proof', proof: await prove(await newKey(), 'app', nonce, challenge.nonce) })
    await expect(peer.next('welcome')).rejects.toThrow('closed')
  })

  it('refuses its own proof and nonce sent back', async () => {
    const { peer } = await greet()
    const challenge = await peer.next('challenge')
    peer.send({ type: 'proof', proof: challenge.proof })
    await expect(peer.next('welcome')).rejects.toThrow('closed')

    const echo = await greet('app', challenge.nonce)
    const second = await echo.peer.next('challenge')
    expect(second.nonce).not.toBe(challenge.nonce)
    echo.peer.send({ type: 'proof', proof: second.proof })
    await expect(echo.peer.next('welcome')).rejects.toThrow('closed')
  })

  it('refuses a proof from an earlier connection', async () => {
    const first = await greet()
    const proof = await prove(key, 'app', first.nonce, (await first.peer.next('challenge')).nonce)
    first.peer.send({ type: 'proof', proof })
    await first.peer.next('welcome')
    const second = await greet('app', first.nonce)
    await second.peer.next('challenge')
    second.peer.send({ type: 'proof', proof })
    await expect(second.peer.next('welcome')).rejects.toThrow('closed')
  })

  it('refuses a proof made for another role', async () => {
    const { peer, nonce } = await greet('app')
    const challenge = await peer.next('challenge')
    peer.send({ type: 'proof', proof: await prove(key, 'relay', nonce, challenge.nonce) })
    await expect(peer.next('welcome')).rejects.toThrow('closed')
  })

  it('refuses a role that does not fit the origin, and the hub’s own role', async () => {
    for (const role of ['relay', 'bridge']) {
      const peer = new Peer(port)
      await peer.opened()
      peer.send({ type: 'hello', version: PROTOCOL_VERSION, role, nonce: newNonce() })
      await expect(peer.next('challenge')).rejects.toThrow('closed')
    }
  })

  it('refuses the app’s role to a program that sends no origin', async () => {
    const peer = new Peer(port, {})
    await peer.opened()
    peer.send({ type: 'hello', version: PROTOCOL_VERSION, role: 'app', nonce: newNonce() })
    await expect(peer.next('challenge')).rejects.toThrow('closed')
  })

  it('says which version it speaks to a client of another', async () => {
    const peer = new Peer(port)
    await peer.opened()
    peer.send({ type: 'hello', version: PROTOCOL_VERSION + 1, role: 'app', nonce: newNonce() })
    expect(await peer.next('unsupported')).toEqual({ type: 'unsupported', version: PROTOCOL_VERSION })
  })

  it.each([
    ['text that is not JSON', 'hello'],
    ['an unknown message', '{"type":"shout"}'],
    ['a message with a field too many', `{"type":"proof","proof":"${'0'.repeat(64)}","more":1}`],
    ['a call before proving anything', '{"type":"call","id":1,"name":"get_story","input":{}}'],
    ['an oversized hello', `{"type":"hello","pad":"${'x'.repeat(2000)}"}`],
  ])('closes on %s', async (_what, message) => {
    const peer = new Peer(port)
    await peer.opened()
    peer.send(message)
    await peer.closed
  })

  it('closes a connection that takes too long', async () => {
    await listen({ handshakeTimeoutMs: 100 })
    const { peer } = await greet()
    await peer.next('challenge')
    await peer.closed
  })
})

describe('calls', () => {
  it('passes a call to the app and its result back', async () => {
    const app = await join(port, key)
    const result = hub.call('get_story', { a: 1 })
    const call = await app.next('call')
    expect(call).toMatchObject({ name: 'get_story', input: { a: 1 } })
    app.send({ type: 'result', id: call.id, result: { ok: true, data: 'it' } })
    expect(await result).toEqual({ ok: true, data: 'it' })
  })

  it('says so when Takuri is not connected', async () => {
    expect(await hub.call('get_story', {})).toMatchObject({ error: expect.stringContaining('not connected') })
  })

  it('tells the older of two apps that it was replaced, and fails what it was doing', async () => {
    const first = await join(port, key)
    const running = hub.call('paint_map', {})
    await first.next('call')
    const second = await join(port, key)
    await first.next('replaced')
    await first.closed
    expect(await running).toMatchObject({ error: expect.stringContaining('another tab') })
    void hub.call('get_story', {})
    await expect(second.next('call')).resolves.toBeDefined()
  })

  it('fails a call when the app disconnects during it, without sending it again', async () => {
    const app = await join(port, key)
    const running = hub.call('save_entry', {})
    await app.next('call')
    app.socket.terminate()
    expect(await running).toMatchObject({ error: expect.stringContaining('may or may not') })
    const next = await join(port, key)
    void hub.call('get_story', {})
    expect(await next.next('call')).toMatchObject({ name: 'get_story' })
  })

  it('tells the app to drop a call that is cancelled or takes too long', async () => {
    await listen({ callTimeoutMs: 100 })
    const app = await join(port, key)
    const controller = new AbortController()
    const cancelled = hub.call('delete_item', {}, controller.signal)
    const first = await app.next('call')
    controller.abort()
    expect(await app.next('cancel')).toEqual({ type: 'cancel', id: first.id })
    expect(await cancelled).toMatchObject({ error: expect.stringContaining('cancelled') })

    const late = hub.call('delete_item', {})
    const second = await app.next('call')
    expect(await app.next('cancel')).toEqual({ type: 'cancel', id: second.id })
    expect(await late).toMatchObject({ error: expect.stringContaining('in time') })
  })

  it('refuses a call over the size limit, and drops an app that sends one', async () => {
    const app = await join(port, key)
    const huge = 'x'.repeat(MAX_MESSAGE_BYTES)
    expect(await hub.call('save_entry', { notes: huge })).toMatchObject({ error: expect.stringContaining('4 MB') })
    app.send(huge + 'x')
    await app.closed
  })

  it('limits how many calls pass in a stretch of time', async () => {
    const app = await join(port, key)
    for (let i = 0; i < 60; i++) void hub.call('get_story', {})
    expect(await hub.call('get_story', {})).toMatchObject({ error: expect.stringContaining('Wait a moment') })
    app.socket.close()
  })

  it('drops an app that talks out of turn', async () => {
    const app = await join(port, key)
    app.send({ type: 'welcome' })
    await app.closed
  })

  it('drops everyone who came in when the secret is replaced', async () => {
    let replace!: () => void
    let watching = true
    await listen({
      watchKey: (changed) => {
        replace = changed
        return () => void (watching = false)
      },
    })
    const app = await join(port, key)
    const relay = await join(port, key, 'relay')
    const greeting = await greet()
    const running = hub.call('paint_map', {})
    await app.next('call')
    replace()
    await Promise.all([app.closed, relay.closed, greeting.peer.closed])
    expect(await running).toMatchObject({ error: expect.stringContaining('disconnected') })
    await hub.close()
    expect(watching).toBe(false)
  })

  it('reads the secret for each connection, so a new one counts at once', async () => {
    const old = key
    key = await newKey()
    await expect(join(port, old)).rejects.toThrow()
    await expect(join(port, key)).resolves.toBeInstanceOf(Peer)
  })
})
