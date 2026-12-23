// @vitest-environment node
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readCode } from '../../src/lib/assistant/protocol'
import { SecretError, loadSecret, replaceSecret, secretFile, watchSecret } from './secret'

let config: string
let file: string

beforeEach(() => {
  config = mkdtempSync(join(tmpdir(), 'takuri-mcp-'))
  file = secretFile({ XDG_CONFIG_HOME: config })
})
afterEach(() => rmSync(config, { recursive: true, force: true }))

const mode = (path: string) => statSync(path).mode & 0o777

describe('the secret file', () => {
  it('lives under XDG_CONFIG_HOME, or ~/.config when that is unset or relative', () => {
    expect(file).toBe(join(config, 'takuri', 'mcp.json'))
    const home = join(homedir(), '.config', 'takuri', 'mcp.json')
    expect(secretFile({})).toBe(home)
    expect(secretFile({ XDG_CONFIG_HOME: 'relative' })).toBe(home)
  })

  it('is made on first use, readable by its owner only, and kept', () => {
    const code = loadSecret(file)
    expect(readCode(code)).toHaveLength(16)
    expect(loadSecret(file)).toBe(code)
    expect(mode(file)).toBe(0o600)
    expect(mode(dirname(file))).toBe(0o700)
    expect(readdirSync(dirname(file))).toEqual(['mcp.json'])
  })

  it('tightens a folder others could read', () => {
    loadSecret(file)
    chmodSync(dirname(file), 0o755)
    replaceSecret(file)
    expect(mode(dirname(file))).toBe(0o700)
  })

  it('is replaced on request', () => {
    const old = loadSecret(file)
    const code = replaceSecret(file)
    expect(code).not.toBe(old)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ secret: code })
    expect(mode(file)).toBe(0o600)
    expect(readdirSync(dirname(file))).toEqual(['mcp.json'])
  })

  it('tells a watcher when it is replaced or removed', async () => {
    loadSecret(file)
    let seen = 0
    const stop = watchSecret(file, () => void seen++)
    // The first look at the file is what later ones are compared with.
    await new Promise((resolve) => setTimeout(resolve, 100))
    loadSecret(file)
    replaceSecret(file)
    await expect.poll(() => seen, { timeout: 3000 }).toBe(1)
    rmSync(file)
    await expect.poll(() => seen, { timeout: 3000 }).toBe(2)
    stop()
  })

  it('is refused when others can read it', () => {
    loadSecret(file)
    chmodSync(file, 0o644)
    expect(() => loadSecret(file)).toThrow(/Other users can read .*chmod 600/)
  })

  it('is refused when it is a link', () => {
    loadSecret(file)
    const target = join(config, 'elsewhere')
    writeFileSync(target, readFileSync(file), { mode: 0o600 })
    rmSync(file)
    symlinkSync(target, file)
    expect(() => loadSecret(file)).toThrow(SecretError)
    expect(() => loadSecret(file)).toThrow('is a link')
  })

  it.each(['', 'nonsense', '{"secret":"1234"}', '{}'])('is refused when it holds %j', (content) => {
    loadSecret(file)
    writeFileSync(file, content)
    expect(() => loadSecret(file)).toThrow('holds no pairing code')
  })
})
