// @vitest-environment node
import { createServer } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Bridge } from './bridge'
import { Hub } from './hub'
import { connectRelay } from './relay'
import { freePort, join, newKey, type Peer } from './test/peer'

let port: number
let key: CryptoKey
let open: { close: () => unknown }[] = []

beforeEach(async () => {
  port = await freePort()
  key = await newKey()
})
afterEach(async () => {
  for (const x of open) await x.close()
  open = []
})

/** A bridge of one takuri-mcp process, and the notes it logs. */
function start(secret = key) {
  const notes: string[] = []
  const bridge = new Bridge({ port, loadKey: async () => secret }, (note) => notes.push(note))
  open.push(bridge)
  return { bridge, notes }
}

/** A hub and a relay on it, with an app connected. */
async function pair() {
  const first = start()
  await expect.poll(() => first.notes).toContainEqual(expect.stringContaining('listening'))
  const second = start()
  await expect.poll(() => second.notes).toContainEqual(expect.stringContaining('passing calls'))
  return { first, second, app: await join(port, key) }
}

/** Answers the next call the app is given with its name. */
async function echo(app: Peer) {
  const { id, name } = await app.next('call')
  app.send({ type: 'result', id, result: { ok: true, data: name } })
}

describe('several takuri-mcp at once', () => {
  it('passes a relay’s calls through the hub', async () => {
    const { second, app } = await pair()
    const result = second.bridge.call('get_story', {})
    await echo(app)
    expect(await result).toEqual({ ok: true, data: 'get_story' })
  })

  it('lets a relay cancel its call, and drops the calls of one that goes', async () => {
    const { second, app } = await pair()
    const controller = new AbortController()
    const cancelled = second.bridge.call('delete_item', {}, controller.signal)
    const { id } = await app.next('call')
    controller.abort()
    expect(await app.next('cancel')).toEqual({ type: 'cancel', id })
    expect(await cancelled).toMatchObject({ error: expect.stringContaining('cancelled') })

    void second.bridge.call('delete_item', {})
    const next = await app.next('call')
    await second.bridge.close()
    expect(await app.next('cancel')).toEqual({ type: 'cancel', id: next.id })
  })

  it('takes over the port when the hub goes, failing what was running without repeating it', async () => {
    const { first, second, app } = await pair()
    const running = second.bridge.call('save_entry', {})
    await app.next('call')
    await first.bridge.close()
    expect(await running).toMatchObject({ error: expect.stringContaining('may or may not') })
    await app.closed
    await expect.poll(() => second.notes).toContainEqual(expect.stringContaining('listening'))
    const back = await join(port, key)
    const result = second.bridge.call('get_story', {})
    // The first thing the app is asked is the new call, not the lost one.
    await echo(back)
    expect(await result).toEqual({ ok: true, data: 'get_story' })
  })

  it('holds a call made while taking over until there is a way to Takuri', async () => {
    const first = start()
    expect(await first.bridge.call('get_story', {})).toMatchObject({
      error: expect.stringContaining('not connected'),
    })
  })

  it('says why a relay with another secret cannot help', async () => {
    const first = start()
    await expect.poll(() => first.notes).toContainEqual(expect.stringContaining('listening'))
    const other = start(await newKey())
    await expect.poll(() => other.notes).toContainEqual(expect.stringContaining('does not know this pairing code'))
    expect(await other.bridge.call('get_story', {})).toMatchObject({
      error: expect.stringContaining('does not know this pairing code'),
    })
  })

  it('gives up on a program that holds the port and is not takuri-mcp', async () => {
    const server = createServer((socket) => socket.on('data', () => socket.end('HTTP/1.1 404 Not Found\r\n\r\n')))
    await new Promise<void>((resolve) => void server.listen(port, '127.0.0.1', resolve))
    open.push(server)
    await expect(connectRelay({ port, loadKey: async () => key })).rejects.toThrow('not takuri-mcp')
    await expect(Hub.listen({ port, loadKey: async () => key })).rejects.toMatchObject({ code: 'EADDRINUSE' })
  })
})
