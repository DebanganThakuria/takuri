import { stubPickers } from './crawl'
import { test } from './fixtures'
import { Rng, act, expectStoryHolds } from './monkey'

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

    await expectStoryHolds(app, seed)
  })
}
