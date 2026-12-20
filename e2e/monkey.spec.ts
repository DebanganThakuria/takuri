import type { Project } from '../src/lib/types'
import { stubPickers } from './crawl'
import { expect, test } from './fixtures'
import { Rng, act } from './monkey'
import { validateProject } from './validate'

/**
 * A seeded random UI fuzzer. Each run opens the sample story and performs random
 * clicks, drags, typing, keys, dialog answers, theme and size changes and
 * navigation. After every action the page must not show the crash screen,
 * throw, log an error or open a native dialog. At the end the story must be
 * well formed, reach disk, and read back from disk exactly as it is in memory.
 *
 * Every run is named after its seed and replays exactly from it. Quick mode
 * (3 seeds, 150 actions) runs with the suite; `MONKEY=long` (or `make monkey`)
 * runs 10 seeds of 1,000 actions.
 */

const LONG = process.env.MONKEY === 'long'
const ACTIONS = LONG ? 1000 : 150
const SEEDS = LONG ? Array.from({ length: 10 }, (_, i) => 1001 + i) : [101, 202, 303]
/** How many of the latest actions a failure reports. */
const TRAIL = 12

/**
 * The story as JSON for comparing memory with disk. Two things are left out: `updatedAt`, because the
 * file format keeps the time of the last save, a few milliseconds off memory; and blank fact rows
 * (an "Add fact" row nobody filled in), which are not written.
 */
const normalise = (p: Project) =>
  JSON.parse(
    JSON.stringify(p, (key, value) => {
      if (key === 'updatedAt') return undefined
      if (key === 'fields') return (value as { key: string; value: string }[]).filter((f) => f.key || f.value)
      return value
    }),
  )

for (const seed of SEEDS) {
  test(`monkey, seed ${seed}, ${ACTIONS} actions`, async ({ app, page, pageErrors }) => {
    test.setTimeout(LONG ? 1_800_000 : 240_000)
    const natives: string[] = []
    page.on('dialog', (d) => {
      natives.push(`native ${d.type()} dialog: ${d.message()}`)
      void d.dismiss()
    })
    const ids = await app.openSample()
    await stubPickers(page)
    await app.saved()

    const rng = new Rng(seed)
    const trail: string[] = []
    for (let n = 1; n <= ACTIONS; n++) {
      let what: string
      try {
        what = await act({ page, rng, ids })
      } catch (err) {
        what = `action threw: ${String(err).split('\n')[0]}`
      }
      trail.push(`${n}. ${what}`)
      const problems = [
        ...((await page.locator('.oops').count()) ? ['crash screen'] : []),
        ...pageErrors.splice(0),
        ...natives.splice(0),
      ]
      if (problems.length)
        throw new Error(
          `monkey seed ${seed} failed at action ${n}:\n${problems.join('\n')}\n${trail.slice(-TRAIL).join('\n')}`,
        )
    }

    // The writer may have closed the story along the way; reopen it from the shelf.
    await page.evaluate(async () => {
      const st = window.__takuri!.useStore.getState()
      if (!st.project) await st.openProject(st.projects[0].id)
    })
    await page.evaluate(() => window.__takuri!.useStore.getState().flush())
    await app.saved()
    const before = await app.project()
    expect(validateProject(before), `seed ${seed}: story is not well formed`).toEqual([])

    // Read the folder with no help from the browser cache: it must give back the story in memory.
    const fromDisk = await page.evaluate(async (id) => {
      const syncPath = '/src/lib/storage/sync.ts'
      const { StoryFolder } = (await import(/* @vite-ignore */ syncPath)) as typeof import('../src/lib/storage/sync')
      const { library } = window.__takuri!
      const dir = await library.root!.getDirectoryHandle(library.folders.get(id)!)
      return { ...(await new StoryFolder(dir).read()).project, id }
    }, before.id)
    expect(validateProject(fromDisk), `seed ${seed}: story read from disk is not well formed`).toEqual([])
    expect(normalise(fromDisk), `seed ${seed}: disk differs from memory`).toEqual(normalise(before))

    // And a reload brings the same story back.
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!window.__takuri!.useStore.getState().project)).toBe(true)
    const reloaded = await app.project()
    expect(validateProject(reloaded), `seed ${seed}: reloaded story is not well formed`).toEqual([])
    expect(normalise(reloaded), `seed ${seed}: reload differs from memory`).toEqual(normalise(before))
  })
}
