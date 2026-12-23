// What Takuri and takuri-mcp say to each other over the local socket: the port, the limits, the handshake and the
// messages. Pure (WebCrypto only), because the bridge bundles this file too.
//
// The handshake, before anything else is accepted:
//   client  hello      its role (app or relay), protocol version and a fresh nonce
//   hub     challenge  its version, a fresh nonce and proof that it knows the pairing secret
//   client  proof      proof that it knows the secret
//   hub     welcome
// A proof is HMAC-SHA-256 over the protocol's label, its version, the prover's role and both nonces, so a proof
// cannot be sent back to its maker (other role) or used again (other nonces). The hub proves itself first: the
// app tells nothing to a program that merely took the port.

/** The port takuri-mcp listens on. The app's Content Security Policy names it, so it is fixed. */
export const PORT = 47800

/** Both ends must speak the same one. */
export const PROTOCOL_VERSION = 1

/** The largest message either end takes. */
export const MAX_MESSAGE_BYTES = 4 * 1024 * 1024

/** How long a connection has to finish the handshake. */
export const HANDSHAKE_TIMEOUT_MS = 5000

/** How long a call may take; a delete waits 120 seconds of it for the writer. */
export const CALL_TIMEOUT_MS = 130_000

/** How many calls the hub passes on within a stretch of time. */
export const RATE_LIMIT = { calls: 60, perMs: 10_000 } as const

/** What a tool call comes back with. */
export type ToolResult = { ok: true; data?: unknown } | { ok: false; error: string }

/** A call that failed, with the reason worded for the agent. */
export const refused = (error: string): ToolResult => ({ ok: false, error })

/** Who connects to the hub. */
export type ClientRole = 'app' | 'relay'

/** Who signs a proof. */
type Signer = ClientRole | 'bridge'

/** Every message of the protocol. */
export type Message =
  | { type: 'hello'; version: number; role: ClientRole; nonce: string }
  | { type: 'challenge'; version: number; nonce: string; proof: string }
  | { type: 'proof'; proof: string }
  | { type: 'welcome' }
  /** The hub speaks another version of the protocol. */
  | { type: 'unsupported'; version: number }
  /** A newer tab of Takuri took this one's place. */
  | { type: 'replaced' }
  | { type: 'call'; id: number; name: string; input: object }
  | { type: 'cancel'; id: number }
  | { type: 'result'; id: number; result: ToolResult }

type Check = (value: unknown) => boolean

const isText: Check = (v) => typeof v === 'string'
const isCount: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** 32 bytes in hexadecimal: a nonce or a proof. */
const isDigest: Check = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
const isResult: Check = (v) => isObject(v) && (v.ok === true || (v.ok === false && typeof v.error === 'string'))

/** The fields each type of message has besides its type. */
const FIELDS: Record<Message['type'], Record<string, Check>> = {
  hello: { version: isCount, role: (v) => v === 'app' || v === 'relay', nonce: isDigest },
  challenge: { version: isCount, nonce: isDigest, proof: isDigest },
  proof: { proof: isDigest },
  welcome: {},
  unsupported: { version: isCount },
  replaced: {},
  call: { id: isCount, name: isText, input: isObject },
  cancel: { id: isCount },
  result: { id: isCount, result: isResult },
}

/** The message in `text`, or null when it is not exactly one of the protocol's. */
export function parseMessage(text: string): Message | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(value) || typeof value.type !== 'string' || !Object.hasOwn(FIELDS, value.type)) return null
  const fields = Object.entries(FIELDS[value.type as Message['type']])
  const fits = Object.keys(value).length === fields.length + 1 && fields.every(([key, check]) => check(value[key]))
  return fits ? (value as Message) : null
}

/** Whether a message is too large to send. */
export const tooLarge = (text: string) => new TextEncoder().encode(text).length > MAX_MESSAGE_BYTES

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

const bytesOf = (digits: string) => Uint8Array.from(digits.match(/../g) ?? [], (pair) => parseInt(pair, 16))

/**
 * The 128-bit pairing secret written in `text` as 32 hexadecimal digits, ignoring spaces, dashes and case. Null
 * when it is not one.
 */
export function readCode(text: string) {
  const digits = text.replace(/[\s-]/g, '').toLowerCase()
  return /^[0-9a-f]{32}$/.test(digits) ? bytesOf(digits) : null
}

/** A new pairing code: 128 random bits, in groups of four digits that are easy to copy. */
export function newCode() {
  return hex(crypto.getRandomValues(new Uint8Array(16))).replace(/(....)(?=.)/g, '$1-')
}

/** The key that proofs are made and checked with. The secret cannot be read back out of it. */
export function importKey(secret: Uint8Array<ArrayBuffer>) {
  return crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

/** A fresh 32-byte random value. */
export const newNonce = () => hex(crypto.getRandomValues(new Uint8Array(32)))

/** What a proof signs: every part in one unambiguous encoding. */
const transcript = (signer: Signer, clientNonce: string, hubNonce: string) =>
  new TextEncoder().encode(JSON.stringify(['takuri-mcp', PROTOCOL_VERSION, signer, clientNonce, hubNonce]))

/** Proof that `signer` holds the secret, good for this pair of nonces only. */
export async function prove(key: CryptoKey, signer: Signer, clientNonce: string, hubNonce: string) {
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, transcript(signer, clientNonce, hubNonce))))
}

/** Whether `proof` is what `signer` must send for these nonces. WebCrypto compares in constant time. */
export function isProof(key: CryptoKey, proof: string, signer: Signer, clientNonce: string, hubNonce: string) {
  return crypto.subtle.verify('HMAC', key, bytesOf(proof), transcript(signer, clientNonce, hubNonce))
}

/** What the client does after one message of the hub. */
export type HandshakeStep =
  | { send: Message }
  | { done: true }
  /** `version`: the hub speaks another one. `code`: it does not know the secret. `protocol`: it talks nonsense. */
  | { failed: 'code' | 'protocol' }
  | { failed: 'version'; theirs: number }

/** The client's half of the handshake, for the app and a relay alike: send `hello`, then answer each message. */
export function clientHandshake(role: ClientRole, key: CryptoKey) {
  const nonce = newNonce()
  let proven = false
  const hello: Message = { type: 'hello', version: PROTOCOL_VERSION, role, nonce }

  async function answer(message: Message | null): Promise<HandshakeStep> {
    if (message?.type === 'unsupported') return { failed: 'version', theirs: message.version }
    if (message?.type === 'welcome' && proven) return { done: true }
    if (message?.type !== 'challenge' || proven || message.nonce === nonce) return { failed: 'protocol' }
    if (message.version !== PROTOCOL_VERSION) return { failed: 'version', theirs: message.version }
    if (!(await isProof(key, message.proof, 'bridge', nonce, message.nonce))) return { failed: 'code' }
    proven = true
    return { send: { type: 'proof', proof: await prove(key, role, nonce, message.nonce) } }
  }

  return { hello, answer }
}
