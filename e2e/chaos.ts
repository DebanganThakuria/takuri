import type { Page } from '@playwright/test'
import { validateProject } from './validate'
import { expect, type App } from './fixtures'

/** Where the sample story's files live in the private file system. */
export const LIBRARY = 'Takuri'
export const STORY = `${LIBRARY}/the-ashen-crown`
/** Chapters one and two of the sample story, and one of its codex entries. */
export const CH1 = 'chapters/01-01-the-girl-who-forgot-her-mother.md'
export const CH2 = 'chapters/01-02-lanterns-at-dusk.md'
export const ENTRY = 'codex/characters/sefa-marrow.md'

/** What can be done to a file from outside Takuri. */
export type Tamper = { remove: true } | { write: string | number[] } | { moveTo: string }

/** Changes a file or folder of the library as another program would. Paths are relative to the story folder. */
export function tamper(page: Page, path: string, op: Tamper) {
  return page.evaluate(
    async ([from, change]) => {
      const root = await navigator.storage.getDirectory()
      const parts = from.split('/')
      let dir = root
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part)
      const name = parts[parts.length - 1]
      let data: BlobPart | null = null
      let to = parts
      if ('write' in change) data = typeof change.write === 'string' ? change.write : new Uint8Array(change.write)
      if ('moveTo' in change) {
        data = await (await dir.getFileHandle(name)).getFile()
        to = change.moveTo.split('/')
      }
      if (data !== null) {
        let target = root
        for (const part of to.slice(0, -1)) target = await target.getDirectoryHandle(part, { create: true })
        const w = await (await target.getFileHandle(to[to.length - 1], { create: true })).createWritable()
        await w.write(data)
        await w.close()
      }
      if (!('write' in change)) await dir.removeEntry(name, { recursive: true })
    },
    [path ? `${STORY}/${path}` : STORY, op] as const,
  )
}

/** A file read with `bytes` as the text it holds. */
export const asText = (latin1: string) => Buffer.from(latin1, 'latin1').toString('utf8')
/** Text as `bytes` would show it once written to a file. */
export const asBytes = (text: string) => Buffer.from(text, 'utf8').toString('latin1')

/** Every file of the library, byte for byte (as latin-1 text), by path relative to the library folder. */
export function bytes(page: Page) {
  return page.evaluate(async (name) => {
    type Dir = FileSystemDirectoryHandle & { values: () => AsyncIterable<FileSystemHandle> }
    const out: Record<string, string> = {}
    const walk = async (dir: Dir, prefix: string) => {
      for await (const h of dir.values()) {
        if (h.kind === 'directory') await walk(h as Dir, `${prefix}${h.name}/`)
        else {
          const buffer = await (await (h as FileSystemFileHandle).getFile()).arrayBuffer()
          out[prefix + h.name] = Array.from(new Uint8Array(buffer), (b) => String.fromCharCode(b)).join('')
        }
      }
    }
    await walk((await (await navigator.storage.getDirectory()).getDirectoryHandle(name)) as Dir, '')
    return out
  }, LIBRARY)
}

/** Faults that can be switched on while the app runs; see `installFaults`. */
interface Faults {
  /** Writes fail with this error name (for example QuotaExceededError) once `allow` have succeeded. */
  failWrites: string | null
  /** Whether opening the file or writing to it throws. */
  failOn: 'create' | 'write'
  /** How many writes still succeed before `failWrites` takes effect. */
  allow: number
  /** The answer to a permission query. */
  permission: 'granted' | 'prompt'
}

/** Lets a test make writes fail and take folder permission away. Call before the app loads. */
export function installFaults(page: Page) {
  return page.addInitScript(() => {
    const w = window as unknown as { faults: Faults }
    w.faults = { failWrites: null, failOn: 'write', allow: 0, permission: 'granted' }
    /** Throws the injected error when the fault is on for this step and no writes are left to allow. */
    const check = (step: 'create' | 'write') => {
      const f = w.faults
      if (f.failWrites && f.failOn === step && f.allow-- <= 0) throw new DOMException('Injected failure', f.failWrites)
    }
    const create = FileSystemFileHandle.prototype.createWritable
    FileSystemFileHandle.prototype.createWritable = async function (this: FileSystemFileHandle, ...args) {
      check('create')
      const writable = await create.apply(this, args)
      const write = writable.write.bind(writable)
      writable.write = async (data) => {
        check('write')
        return write(data)
      }
      return writable
    }
    const handle = FileSystemHandle.prototype as unknown as Record<string, unknown>
    handle.queryPermission = async () => w.faults.permission
    handle.requestPermission = async () => (w.faults.permission = 'granted')
  })
}

/** Changes the faults in a running page. */
export function setFaults(page: Page, patch: Partial<Faults>) {
  return page.evaluate((p) => Object.assign((window as unknown as { faults: Faults }).faults, p), patch)
}

/** The warnings Takuri shows: a toast about a bad file, or the not saved notice. */
export const warning = (page: Page) =>
  page.locator('.toast:has-text("problems"), .toast:has-text("Not saved"), .save-problem')

/** Waits for the story to reach disk, allowing for the 5 second retry. */
export const savedEventually = (app: App) => expect(app.page.locator('.save-state.ok')).toBeVisible({ timeout: 20_000 })

/** The story as it reads back after a reload (cache and disk both in play), checked for being well formed. */
export async function reloaded(app: App) {
  const { page } = app
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!window.__takuri!.useStore.getState().project)).toBe(true)
  const project = await app.project()
  expect(validateProject(project)).toEqual([])
  return project
}
