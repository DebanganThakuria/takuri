import type { Page } from '@playwright/test'
import { disk, expect, settle, test, writeOutside, type App } from './fixtures'

/** Screen position of the centre of a hex, by column and row as a reader counts them in the map file. */
function hexAt(page: Page, col: number, row: number) {
  return page.evaluate(
    async ([c, r]) => {
      const hexPath = '/src/lib/atlas/hex.ts'
      const geoPath = '/src/features/atlas/canvas/geometry.ts'
      const hex = (await import(/* @vite-ignore */ hexPath)) as typeof import('../src/lib/atlas/hex')
      const geo = (await import(/* @vite-ignore */ geoPath)) as typeof import('../src/features/atlas/canvas/geometry')
      const world = document.querySelector<SVGGElement>('.map-canvas > svg > g')!
      const p = hex.hexToPixel(hex.toHex({ col: c, row: r }), geo.HEX_SIZE)
      const s = new DOMPoint(p.x, p.y).matrixTransform(world.getScreenCTM()!)
      return { x: s.x, y: s.y }
    },
    [col, row],
  )
}

async function click(page: Page, col: number, row: number) {
  const p = await hexAt(page, col, row)
  await page.mouse.click(p.x, p.y)
}

/** Presses on one hex and drags to another in a few quick moves, like a fast stroke. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await hexAt(page, ...from)
  const b = await hexAt(page, ...to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 2 })
  await page.mouse.move(b.x, b.y, { steps: 2 })
  await page.mouse.up()
}

const brush = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** Adds an empty tile map called `name` through the New map dialog and waits for it to open. */
async function newMap(page: Page, name: string) {
  await page.getByRole('button', { name: 'New map' }).click()
  await page.locator('.modal input').fill(name)
  await page.locator('.modal').getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.atlas-tab.on')).toHaveText(name)
  await expect(page.locator('.map-canvas > svg > g')).toHaveAttribute('transform', /scale/)
}

/** How many hexes the named map has painted; 0 while the story is still loading. */
const painted = (page: Page, name: string) =>
  page.evaluate((n) => {
    const m = window.__takuri!.useStore.getState().project?.maps.find((x) => x.name === n)
    return m?.kind === 'tiles' ? Object.keys(m.cells).length : 0
  }, name)

const tileMap = async (app: App, name: string) => {
  const m = (await app.project()).maps.find((x) => x.name === name)
  if (m?.kind !== 'tiles') throw new Error(`no tile map called ${name}`)
  return m
}

test.describe('the map maker', () => {
  test('a new map is empty, with a faint ring of hexes to start on', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    expect((await tileMap(app, 'Isle')).cells).toEqual({})
    const ring = await page.locator('.hex-empty').getAttribute('d')
    expect(ring!.split('M').length - 1).toBe(37)
  })

  test('picking a tile and clicking paints one hex; dragging paints a stroke that undoes as one step', async ({
    app,
    page,
  }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    await brush(page, 'Tundra grass').click()
    await click(page, 0, 0)
    await expect.poll(() => painted(page, 'Isle')).toBe(1)

    await drag(page, [-3, 1], [2, 1])
    const cells = Object.keys((await tileMap(app, 'Isle')).cells)
    expect(cells.length).toBe(7)
    // The stroke is one connected line of hexes: sorted along the row, each is the next one's neighbour.
    const row = cells.map((k) => k.split(',').map(Number)).filter(([, r]) => r === 1)
    expect(row.length).toBe(6)
    const qs = row.map(([q]) => q).toSorted((a, b) => a - b)
    expect(qs.every((q, i) => i === 0 || q - qs[i - 1] === 1)).toBe(true)

    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => painted(page, 'Isle')).toBe(1)
  })

  test('painting a feature keeps the terrain, and painting terrain keeps the feature', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    await brush(page, 'Tundra grass').click()
    await click(page, 1, 1)
    await brush(page, 'Snowy pines').click()
    await click(page, 1, 1)
    await brush(page, 'Tundra grass').click()
    await click(page, 1, 1)
    const cells = Object.values((await tileMap(app, 'Isle')).cells)
    expect(cells).toEqual([{ terrain: 'tundra-grass', feature: 'snowy-pine-1' }])
  })

  test('with no brush a click opens the hex menu; removing a feature offers Undo', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    await brush(page, 'Snowy pines').click()
    await click(page, 0, 0)
    await page.getByRole('button', { name: 'No brush (edit)' }).click()
    await click(page, 0, 0)
    await page.locator('.menu').getByText('Remove feature').click()
    await expect.poll(() => painted(page, 'Isle')).toBe(0)
    const toast = page.locator('.toast', { hasText: 'Removed Snowy pines' })
    await toast.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(async () => (await tileMap(app, 'Isle')).cells).not.toEqual({})
  })

  test('marked places glow and show on the codex page; two stops draw a journey', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    await brush(page, 'Tundra grass').click()
    await drag(page, [-2, 0], [2, 0])
    await page.getByRole('button', { name: 'No brush (edit)' }).click()
    for (const [col, name] of [
      [-2, 'Emberfall'],
      [2, 'Lantern Archive'],
    ] as const) {
      await click(page, col, 0)
      await page.locator('.menu').getByText('Mark as a place').click()
      await page.locator('.modal .pick-row', { hasText: name }).click()
    }
    await expect(page.locator('.place-ring')).toHaveCount(2)
    await expect(page.locator('.place-ring').first()).toBeVisible()

    await page.getByLabel('Start a journey').selectOption({ label: 'Sefa Marrow' })
    const add = page.getByLabel('Add a stop to Sefa Marrow journey')
    await add.selectOption({ label: 'Emberfall' })
    await expect(page.locator('.journey-line')).toHaveCount(0)
    await add.selectOption({ label: 'Lantern Archive' })
    await expect(page.locator('.journey-line')).toHaveCount(1)
    expect(await page.locator('.journey-line').getAttribute('d')).toMatch(/^M.*L/)

    const emberfall = (await app.project()).entities.find((e) => e.name === 'Emberfall')!
    await app.go(`#/codex/location/${emberfall.id}`)
    await page.getByRole('button', { name: 'Appearances & links' }).click()
    await expect(page.getByText('On the map: Isle')).toBeVisible()
  })

  test('painting at the edge of the ring grows the map', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    const count = async () => ((await page.locator('.hex-empty').getAttribute('d')) ?? '').split('M').length - 1
    await brush(page, 'Tundra grass').click()
    await click(page, 0, 0)
    await expect.poll(count).toBe(18)
    await click(page, 2, 0)
    await expect.poll(count).toBeGreaterThan(18)
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom out' }).click()
    await settle(page)
    // Two hexes past the last painted one lay outside the first ring and are paintable now.
    await click(page, 4, 0)
    await expect.poll(() => painted(page, 'Isle')).toBe(3)
  })

  test('the map is written to maps/<slug>.md and read back after a reload', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    await newMap(page, 'Isle')
    await brush(page, 'Tundra grass').click()
    await drag(page, [-3, 0], [2, 0])
    await app.saved()
    await expect
      .poll(async () => Object.keys(await disk(page)).some((p) => p.endsWith('/maps/isle.md')), { timeout: 8000 })
      .toBe(true)
    const file = Object.entries(await disk(page)).find(([p]) => p.endsWith('/maps/isle.md'))![1]
    expect(file).toContain('origin: [-3, 0]')
    expect(file).toContain('tu tu tu tu tu tu')

    await page.reload()
    await expect.poll(() => painted(page, 'Isle')).toBe(6)
  })

  test('a hand-edited file with an unknown tile code shows a warning and keeps the code', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.saved()
    const [path, text] = Object.entries(await disk(page)).find(([p]) => p.endsWith('/maps/varrow.md'))!
    const edited = text.replace(/(## Terrain\n\n)ic /, '$1zz ')
    expect(edited).not.toBe(text)
    await writeOutside(page, `Takuri/${path}`, edited)
    await page.reload()
    await expect(page.locator('.toast', { hasText: 'tile code "zz" is not in the legend' })).toBeVisible()
    await app.go(`#/atlas/${ids.map}`)
    await expect(page.locator('.hex-unknown')).toHaveCount(1)

    await brush(page, 'Tundra grass').click()
    await click(page, 6, 6)
    await app.saved()
    await expect
      .poll(async () => Object.entries(await disk(page)).find(([p]) => p.endsWith('/maps/varrow.md'))?.[1])
      .toContain('zz ')
  })

  test('clearing a map and deleting a map both ask first', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/atlas/${ids.map}`)
    const cellCount = async () => Object.keys((await tileMap(app, 'Varrow')).cells).length
    const before = await cellCount()
    expect(before).toBeGreaterThan(10)

    await page.getByRole('button', { name: 'Map options' }).click()
    await page.locator('.menu').getByText('Clear map').click()
    await app.dismiss()
    expect(await cellCount()).toBe(before)

    await page.getByRole('button', { name: 'Map options' }).click()
    await page.locator('.menu').getByText('Clear map').click()
    await app.confirm()
    await expect.poll(cellCount).toBe(0)
    await page.locator('.toast', { hasText: 'Cleared Varrow' }).getByRole('button', { name: 'Undo' }).click()
    await expect.poll(cellCount).toBe(before)

    await page.getByRole('button', { name: 'Map options' }).click()
    await page.locator('.menu').getByText('Delete map').click()
    await app.dismiss()
    expect((await app.project()).maps.length).toBe(1)
  })
})

test('an older image map opens read only, and Start a tile map lists its pins to place', async ({ app, page }) => {
  await app.openSample()
  const emberfall = (await app.project()).entities.find((e) => e.name === 'Emberfall')!
  await page.evaluate((locationId) => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const store = window.__takuri!.useStore
    const legacy = {
      kind: 'image' as const,
      id: 'map_old',
      name: 'Old chart',
      image: png,
      pins: [
        { id: 'pin_a', x: 0.3, y: 0.4, label: 'Ember pin', locationId },
        { id: 'pin_b', x: 0.6, y: 0.5, label: 'Lone tower' },
      ],
      journeys: [],
    }
    store.setState((s) => ({ project: { ...s.project!, maps: [...s.project!.maps, legacy] } }))
  }, emberfall.id)
  await app.go('#/atlas/map_old')
  await expect(page.getByText('This map is a picture, so it is read only.')).toBeVisible()
  await expect(page.locator('.legacy-frame .pin')).toHaveCount(2)
  await expect(page.locator('.tile-palette')).toHaveCount(0)

  await page.getByRole('button', { name: 'Start a tile map' }).click()
  await expect(page.locator('.atlas-tab.on')).toHaveText('Old chart (tiles)')
  const list = page.getByRole('region', { name: 'Places to put on the map' })
  await expect(list).toContainText('Emberfall')
  await expect(list).toContainText('Lone tower')
  await expect(list).toContainText('not in codex')
  const maps = (await app.project()).maps
  expect(maps.map((m) => m.name)).toEqual(['Varrow', 'Old chart', 'Old chart (tiles)'])
  expect(maps[1].kind).toBe('image')

  // Choose a place from the list, then click a hex to put it there.
  await list.getByRole('button', { name: 'Emberfall' }).click()
  await click(page, 1, 1)
  await expect(page.locator('.place-ring')).toHaveCount(1)
  await expect(list).not.toContainText('Emberfall')
})
