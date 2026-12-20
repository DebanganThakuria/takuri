import type { CDPSession, Page } from '@playwright/test'
import { expect, type App } from './fixtures'

/** Opens a novel-sized story (60 chapters, about 210,000 words, 150 codex entries) in an app with a folder chosen. */
export async function buildNovel(page: Page) {
  await page.evaluate(async () => {
    // Runs in the page, where the dev server serves the app's own modules.
    const modulePath = '/src/lib/actions.ts'
    const A = (await import(/* @vite-ignore */ modulePath)) as typeof import('../src/lib/actions')
    const st = window.__takuri!.useStore.getState()
    const p = A.blankProject('Perf Novel')
    const names: string[] = []
    const kinds = ['character', 'location', 'item', 'faction', 'lore'] as const
    for (let i = 0; i < 150; i++) {
      const e = A.newEntity(kinds[i % 5], `Name${i} ${['Ash', 'Vale', 'Thorn', 'Reed', 'Kest'][i % 5]}`)
      e.summary = 'A figure of some importance whose role grows as the story goes on.'
      p.entities.push(e)
      names.push(e.name)
    }
    const words =
      'the ash fell soft on the lantern row and she thought of fire memory and the long road north where the queen waited in her tower'.split(
        ' ',
      )
    p.volumes.push(A.newVolume('Volume Two', 1), A.newVolume('Volume Three', 2))
    p.chapters = []
    for (let c = 0; c < 60; c++) {
      const ch = A.newChapter(p.volumes[Math.floor(c / 20)].id, c % 20, `Chapter ${c + 1}`)
      const paras: string[] = []
      for (let k = 0; k < 35; k++) {
        const w: string[] = []
        for (let j = 0; j < 100; j++) w.push(words[(c * 7 + k * 13 + j) % words.length])
        if (k % 4 === 0) w.push(`[[${names[(c + k) % names.length]}]]`)
        paras.push(w.join(' ') + '.')
      }
      ch.body = paras.join('\n\n')
      ch.status = 'draft'
      p.chapters.push(ch)
    }
    for (let i = 0; i < 40; i++) p.events.push(A.newEvent(p.lanes[0].id, i * 3, `Event ${i}`))
    await st.addProject(p)
    await st.openProject(p.id)
  })
  await expect(page.locator('.dash-hero')).toBeVisible()
}

/** The browser's own counters for the page, by name (task and script time in seconds, heap in bytes). */
export async function metrics(cdp: CDPSession): Promise<Record<string, number>> {
  const { metrics: list } = await cdp.send('Performance.getMetrics')
  return Object.fromEntries(list.map((m) => [m.name, m.value]))
}

/** Counters after two full garbage collections, so heap and listener counts show only what is still reachable. */
export async function settled(cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  return metrics(cdp)
}

/** How many listeners `window` and `document` hold. */
export async function globalListeners(cdp: CDPSession) {
  let total = 0
  for (const target of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: target })
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! })
    total += listeners.length
  }
  return total
}

/** Share of the wall time the main thread spent in tasks while `work` ran, in percent. */
export async function cpuShare(cdp: CDPSession, work: () => Promise<void>) {
  const before = await metrics(cdp)
  await work()
  const after = await metrics(cdp)
  return (100 * (after.TaskDuration - before.TaskDuration)) / (after.Timestamp - before.Timestamp)
}

const PROSE = 'She walked on through the falling ash, counting her steps and the lanterns she passed. '

/** Types in the focused editor for `seconds`, about eight keys a second, with a new paragraph now and then. */
export async function typeFor(page: Page, seconds: number) {
  const end = Date.now() + seconds * 1000
  for (let i = 0; Date.now() < end; i++) {
    await page.keyboard.type(PROSE[i % PROSE.length])
    if (i % 400 === 399) await page.keyboard.press('Enter')
    await page.waitForTimeout(110)
  }
}

/** Opens a chapter and puts the cursor at the end of the text. */
export async function focusEditor(page: Page, chapter: string) {
  await page.evaluate((id) => (location.hash = `#/write/${id}`), chapter)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
}

/** The ids a full visit needs: the novel's chapters, a second story and the first story again. */
interface Visit {
  chapters: string[]
  other: string
  first: string
}

/** One lap of the app: every screen, the palette, guide and switcher opened and closed, other chapters, another story and back. */
export async function visitEverything(app: App, page: Page, { chapters, other, first }: Visit) {
  const screens = [
    '',
    `write/${chapters[3]}`,
    'board',
    'timeline',
    'codex/character',
    'atlas',
    'plot',
    'plot/arcs',
    'plot/plants',
    'settings/appearance',
    'settings/data',
  ]
  const openStory = (id: string) => page.evaluate((i) => window.__takuri!.useStore.getState().openProject(i), id)
  for (const screen of screens) await app.go(`#/${screen}`)
  await app.go('#/')
  for (const open of [
    () => page.keyboard.press('ControlOrMeta+k'),
    () => page.keyboard.press('Shift+?'),
    () => page.locator('.rail-logo').click(),
  ]) {
    await open()
    await page.keyboard.press('Escape')
  }
  for (const id of [chapters[1], chapters[2], chapters[0]]) await app.go(`#/write/${id}`)
  await openStory(other)
  await app.go('#/')
  await openStory(first)
  await app.go('#/')
}

/** The novel open on a chapter in the middle of the book with the cursor in the editor, and the browser's counters. */
export async function openNovel(app: App, page: Page) {
  await app.open()
  await buildNovel(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const chapters = await page.evaluate(() => window.__takuri!.useStore.getState().project!.chapters.map((c) => c.id))
  await focusEditor(page, chapters[30])
  await app.saved()
  await page.waitForTimeout(3000)
  return { cdp, chapters }
}
