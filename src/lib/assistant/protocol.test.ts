import { describe, expect, it } from 'vitest'
import {
  PROTOCOL_VERSION,
  clientHandshake,
  importKey,
  isProof,
  newCode,
  newNonce,
  parseMessage,
  prove,
  readCode,
  type Message,
} from './protocol'

const newKey = () => importKey(readCode(newCode())!)

describe('the pairing code', () => {
  it('is 128 random bits in groups that are easy to copy', () => {
    const code = newCode()
    expect(code).toMatch(/^([0-9a-f]{4}-){7}[0-9a-f]{4}$/)
    expect(newCode()).not.toBe(code)
  })

  it('is read with or without spaces and dashes, in either case', () => {
    const code = newCode()
    expect(readCode(`  ${code.toUpperCase().replaceAll('-', ' ')}\n`)).toEqual(readCode(code))
  })

  it.each(['', 'abcd', `${'a'.repeat(31)}g`, 'a'.repeat(33)])('is not %j', (text) => {
    expect(readCode(text)).toBeNull()
  })

  it('cannot be read back out of its key', async () => {
    await expect(crypto.subtle.exportKey('raw', await newKey())).rejects.toThrow()
  })
})

describe('proofs', () => {
  it('hold only for their signer, nonces and secret', async () => {
    const [key, other, a, b] = [await newKey(), await newKey(), newNonce(), newNonce()]
    const proof = await prove(key, 'app', a, b)
    expect(await isProof(key, proof, 'app', a, b)).toBe(true)
    for (const wrong of [
      isProof(key, proof, 'relay', a, b),
      isProof(key, proof, 'bridge', a, b),
      isProof(key, proof, 'app', b, a),
      isProof(key, proof, 'app', a, newNonce()),
      isProof(other, proof, 'app', a, b),
    ])
      expect(await wrong).toBe(false)
  })
})

describe('parseMessage', () => {
  it.each<Message>([
    { type: 'welcome' },
    { type: 'cancel', id: 1 },
    { type: 'call', id: 1, name: 'get_story', input: {} },
    { type: 'result', id: 1, result: { ok: false, error: 'no' } },
  ])('takes $type', (message) => {
    expect(parseMessage(JSON.stringify(message))).toEqual(message)
  })

  it.each([
    'nonsense',
    'null',
    '[]',
    '{}',
    '{"type":"__proto__"}',
    '{"type":"cancel"}',
    '{"type":"cancel","id":-1}',
    '{"type":"cancel","id":1,"more":true}',
    '{"type":"call","id":1,"name":"x","input":[]}',
    '{"type":"result","id":1,"result":{"ok":false}}',
    '{"type":"proof","proof":"abc"}',
  ])('refuses %s', (text) => expect(parseMessage(text)).toBeNull())
})

/** A client that has said hello, and the hub's answer to it, signed with `hubKey`. */
async function greeted(hubKey?: CryptoKey) {
  const key = await newKey()
  const handshake = clientHandshake('app', key)
  const { nonce } = handshake.hello as Extract<Message, { type: 'hello' }>
  const hubNonce = newNonce()
  const challenge: Message = {
    type: 'challenge',
    version: PROTOCOL_VERSION,
    nonce: hubNonce,
    proof: await prove(hubKey ?? key, 'bridge', nonce, hubNonce),
  }
  return { handshake, challenge, nonce, key }
}

describe('the client’s handshake', () => {
  it('proves the secret to a hub that proved it, then waits for its welcome', async () => {
    const { handshake, challenge, nonce, key } = await greeted()
    const step = await handshake.answer(challenge)
    const { proof } = (step as { send: Extract<Message, { type: 'proof' }> }).send
    expect(await isProof(key, proof, 'app', nonce, (challenge as { nonce: string }).nonce)).toBe(true)
    expect(await handshake.answer({ type: 'welcome' })).toEqual({ done: true })
  })

  it('tells a hub that does not know the secret nothing', async () => {
    const { handshake, challenge } = await greeted(await newKey())
    expect(await handshake.answer(challenge)).toEqual({ failed: 'code' })
  })

  it('does not take a welcome from a hub that proved nothing', async () => {
    const { handshake } = await greeted()
    expect(await handshake.answer({ type: 'welcome' })).toEqual({ failed: 'protocol' })
  })

  it('refuses its own nonce sent back, a second challenge, and anything else', async () => {
    const { handshake, challenge, nonce } = await greeted()
    expect(await handshake.answer({ ...(challenge as object), nonce } as Message)).toEqual({ failed: 'protocol' })
    expect(await handshake.answer(null)).toEqual({ failed: 'protocol' })
    await handshake.answer(challenge)
    expect(await handshake.answer(challenge)).toEqual({ failed: 'protocol' })
  })

  it('reports a hub of another version', async () => {
    const { handshake, challenge } = await greeted()
    const newer = { failed: 'version', theirs: 9 }
    expect(await handshake.answer({ ...(challenge as object), version: 9 } as Message)).toEqual(newer)
    expect(await handshake.answer({ type: 'unsupported', version: 9 })).toEqual(newer)
  })
})
