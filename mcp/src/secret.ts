// The pairing secret on disk: ~/.config/takuri/mcp.json, readable by its owner only.

import { randomUUID } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  constants,
  fstatSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  unwatchFile,
  watchFile,
  writeFileSync,
  type Stats,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { newCode, readCode } from '../../src/lib/assistant/protocol'

/** Why the secret file cannot be used, in words for the person at the terminal. */
export class SecretError extends Error {}

/** Where the secret is kept, honouring XDG_CONFIG_HOME (a relative value does not count). */
export function secretFile(env: NodeJS.ProcessEnv = process.env) {
  const config = env.XDG_CONFIG_HOME
  return join(config && isAbsolute(config) ? config : join(homedir(), '.config'), 'takuri', 'mcp.json')
}

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code

/** The text of the file, after checking that nobody else can read it. Null when there is none. */
function readOwnFile(file: string) {
  let fd: number
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW)
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return null
    if (codeOf(err) === 'ELOOP') throw new SecretError(`${file} is a link. Remove it and run takuri-mcp again.`)
    throw err
  }
  try {
    const info = fstatSync(fd)
    if (!info.isFile()) throw new SecretError(`${file} is not a file. Remove it and run takuri-mcp again.`)
    // Windows has no such permission bits.
    if (process.platform !== 'win32' && (info.mode & 0o077 || info.uid !== process.getuid!()))
      throw new SecretError(
        `Other users can read ${file}. Run "chmod 600 ${file}", or delete it and pair Takuri again.`,
      )
    return readFileSync(fd, 'utf8')
  } finally {
    closeSync(fd)
  }
}

/** The pairing code in the file, or null when there is no file yet. */
function readSecret(file: string) {
  const text = readOwnFile(file)
  if (text === null) return null
  let code: unknown
  try {
    code = (JSON.parse(text) as { secret?: unknown }).secret
  } catch {
    code = undefined
  }
  if (typeof code !== 'string' || !readCode(code))
    throw new SecretError(`${file} holds no pairing code. Delete it and pair Takuri again.`)
  return code
}

/**
 * Writes a new code to a file of its own and moves it into place with `place`, so the secret file is never seen
 * half written.
 */
function writeSecret(file: string, place: (from: string, to: string) => void) {
  const dir = dirname(file)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  const draft = `${file}.${randomUUID()}`
  writeFileSync(draft, `${JSON.stringify({ secret: newCode() })}\n`, { mode: 0o600, flag: 'wx' })
  try {
    place(draft, file)
  } finally {
    rmSync(draft, { force: true })
  }
}

/** The pairing code, made on first use. Processes that start together agree on one. */
export function loadSecret(file: string): string {
  const code = readSecret(file)
  if (code) return code
  try {
    // A link, unlike a rename, fails when another process got there first.
    writeSecret(file, linkSync)
  } catch (err) {
    if (codeOf(err) !== 'EEXIST') throw err
  }
  return readSecret(file)!
}

/** Replaces the pairing code with a new one, which every Takuri must then be paired with. */
export function replaceSecret(file: string) {
  writeSecret(file, renameSync)
  return readSecret(file)!
}

/** How often the file is looked at, so how long a connection made with a replaced code can last. */
const WATCH_MS = 500

/** Calls `changed` when the secret file is replaced or removed, until the returned function is called. */
export function watchSecret(file: string, changed: () => void) {
  // Looked at rather than listened to: the file is replaced by another, which a listener on it would not see.
  const look = (now: Stats, before: Stats) => {
    if (now.ino !== before.ino || now.mtimeMs !== before.mtimeMs) changed()
  }
  watchFile(file, { interval: WATCH_MS, persistent: false }, look)
  return () => unwatchFile(file, look)
}
