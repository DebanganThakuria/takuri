import { test as base, expect, type Page } from '@playwright/test'

/** Routes of the open story that every screen-level suite visits. */
export interface SampleIds {
  chapter: string
  map: string
  character: string
  location: string
  item: string
  faction: string
  lore: string
}

/**
 * Waits until every finite animation on the page (menus popping in, screens rising) has ended or been cancelled.
 * The editor's cursor is left out: its one blink turns into an endless one when the editor gains focus.
 */
export const settle = (page: Page) =>
  page.evaluate(async () => {
    const finite = document.getAnimations().filter((a) => {
      const target = (a.effect as KeyframeEffect | null)?.target
      return a.effect?.getComputedTiming().iterations !== Infinity && !target?.classList.contains('cm-cursorLayer')
    })
    await Promise.allSettled(finite.map((a) => a.finished))
  })

/** Every file under the private file system's Takuri folder, by path. Images show as their size. */
export function disk(page: Page, folder = 'Takuri') {
  return page.evaluate(async (name) => {
    type Dir = FileSystemDirectoryHandle & { values: () => AsyncIterable<FileSystemHandle> }
    const out: Record<string, string> = {}
    const walk = async (dir: Dir, prefix: string) => {
      for await (const h of dir.values()) {
        if (h.kind === 'directory') await walk(h as Dir, `${prefix}${h.name}/`)
        else {
          const f = await (h as FileSystemFileHandle).getFile()
          out[prefix + h.name] = /\.(md|json)$/.test(h.name) ? await f.text() : `${f.size} bytes`
        }
      }
    }
    const root = await navigator.storage.getDirectory()
    await walk((await root.getDirectoryHandle(name, { create: true })) as Dir, '')
    return out
  }, folder)
}

/** Writes a file into the private file system, as another program would. */
export function writeOutside(page: Page, path: string, text: string) {
  return page.evaluate(
    async ([p, t]) => {
      const parts = p.split('/')
      let dir = await navigator.storage.getDirectory()
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true })
      const w = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable()
      await w.write(t)
      await w.close()
    },
    [path, text] as const,
  )
}

/** Helpers for driving Takuri. */
export class App {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** Loads the app on empty storage, chooses the library folder, and waits for the welcome screen. */
  async open() {
    await this.page.goto('/')
    await this.chooseFolder()
  }

  /** The first-run step: picks the library folder (the browser's private file system, see `page` below). */
  async chooseFolder() {
    await expect(this.page.locator('.library').first()).toBeVisible()
    await this.page.getByRole('button', { name: 'Choose a folder' }).click()
    await expect(this.page.locator('.folder-step')).toHaveCount(0)
  }

  /** Waits until every change to the open story is written to disk. */
  async saved() {
    await expect(this.page.locator('.save-state.ok')).toBeVisible({ timeout: 10_000 })
  }

  /** Opens the bundled sample story from the welcome screen. */
  async openSample(): Promise<SampleIds> {
    await this.open()
    await this.page.getByRole('button', { name: /sample/i }).click()
    await expect(this.page.locator('.dash-hero')).toBeVisible()
    return this.sampleIds()
  }

  /** The ids in the open sample story that specs navigate by. */
  sampleIds(): Promise<SampleIds> {
    return this.page.evaluate(() => {
      const p = window.__takuri!.useStore.getState().project!
      const first = (kind: string) => p.entities.find((e) => e.kind === kind)!.id
      return {
        chapter: p.chapters[0].id,
        map: p.maps[0].id,
        character: first('character'),
        location: first('location'),
        item: first('item'),
        faction: first('faction'),
        lore: first('lore'),
      }
    })
  }

  /** Navigates inside the single-page app and waits for the screen to settle. */
  async go(hash: string) {
    await this.page.evaluate((h) => (location.hash = h), hash)
    await expect(this.page.locator('main .skeleton')).toHaveCount(0)
    await settle(this.page)
  }

  /** The open story, read from the store. */
  project() {
    return this.page.evaluate(() => window.__takuri!.useStore.getState().project!)
  }

  settings() {
    return this.page.evaluate(() => window.__takuri!.useStore.getState().settings)
  }

  /** Types at the end of a chapter. */
  async type(chapter: string, text: string) {
    await this.page.evaluate((id) => (location.hash = `#/write/${id}`), chapter)
    await this.page.locator('.cm-content').click()
    await this.page.keyboard.press('ControlOrMeta+End')
    await this.page.keyboard.type(text)
  }

  /** Confirms the open "are you sure" dialog. */
  async confirm() {
    const dialog = this.page.locator('.modal.confirm')
    await expect(dialog).toBeVisible()
    await dialog.locator('.btn-danger-solid').click()
    await expect(dialog).toHaveCount(0)
  }

  /** Backs out of the open "are you sure" dialog with Escape. */
  async dismiss() {
    const dialog = this.page.locator('.modal.confirm')
    await expect(dialog).toBeVisible()
    await this.page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }

  /** Fails when the crash screen is showing. */
  async expectHealthy() {
    await expect(this.page.locator('.oops')).toHaveCount(0)
  }
}

/**
 * `app` drives Takuri; every test also fails on an uncaught page error or a
 * console error, so a screen that renders but throws still fails.
 */
export const test = base.extend<{ app: App; pageErrors: string[] }>({
  // The folder picker returns a folder in the browser's private file system,
  // which has the same API as a folder on disk. Each test starts with it empty.
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>
      w.showDirectoryPicker = async () => {
        const root = await navigator.storage.getDirectory()
        return root.getDirectoryHandle(String(w.takuriTestFolder ?? 'Takuri'), { create: true })
      }
    })
    await use(page)
  },
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('[vite]')) errors.push(m.text())
      })
      await use(errors)
      expect(errors, 'page errors').toEqual([])
    },
    { auto: true },
  ],
  app: async ({ page, context }, use) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await use(new App(page))
  },
})

export { expect }
