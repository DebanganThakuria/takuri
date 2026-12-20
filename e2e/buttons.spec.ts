import { clickNth, collect, OVERLAYS, restore, saveSnapshot, stubPickers } from './crawl'
import { expect, settle, test } from './fixtures'
import { SCREENS } from './screens'

/**
 * The button crawler. On every screen it clicks every visible button, link,
 * tab, switch and checkbox, each from a fresh copy of the sample story, then
 * every control inside a menu or dialog that click opened. A click fails the
 * test when it shows the crash screen, throws, opens a native browser dialog,
 * or leaves a dialog that Escape cannot close.
 */

for (const screen of SCREENS) {
  test(`every control works: ${screen.name}`, async ({ app, page }) => {
    test.setTimeout(240_000)
    const problems: string[] = []
    page.on('dialog', (d) => {
      problems.push(`native ${d.type()} dialog: ${d.message()}`)
      void d.dismiss()
    })
    const ids = await app.openSample()
    await stubPickers(page)
    await saveSnapshot(page)

    const check = async (path: string) => {
      if (await page.locator('.oops').count()) problems.push(`${path}: crash screen`)
      for (let i = 0; i < 3 && (await page.locator('.modal').count()); i++) {
        await page.keyboard.press('Escape')
        await settle(page)
      }
      if (await page.locator('.modal').count()) problems.push(`${path}: dialog did not close on Escape`)
    }

    await restore(app, screen, ids)
    const labels = await collect(page, screen.scope, 'a', !screen.rail)
    expect(labels.length, 'controls found').toBeGreaterThan(0)

    for (let i = 0; i < labels.length; i++) {
      const path = `${screen.name} > ${labels[i]}`
      await restore(app, screen, ids)
      const opened = await clickNth(page, screen.scope, 'a', !screen.rail, labels, i)
      if (opened === null) continue
      await check(path)
      if (!opened || screen.scope) continue

      // One level deeper: every control inside the menu or dialog that opened.
      const inner = await collect(page, OVERLAYS, 'b', true)
      for (let j = 0; j < inner.length; j++) {
        await restore(app, screen, ids)
        if ((await clickNth(page, screen.scope, 'a', !screen.rail, labels, i)) === null) break
        await settle(page)
        if ((await clickNth(page, OVERLAYS, 'b', true, inner, j)) === null) continue
        await check(`${path} > ${inner[j]}`)
      }
    }
    expect(problems).toEqual([])
  })
}
