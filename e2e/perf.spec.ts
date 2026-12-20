import { expect, test } from './fixtures'
import { buildNovel, cpuShare, globalListeners, openNovel, settled, typeFor, visitEverything } from './perfKit'

/**
 * Performance budgets on a novel-sized story (60 chapters, ~210,000 words, 150
 * codex entries) with the CPU slowed 6x to mimic a weak laptop. Opt-in, since
 * timings depend on the machine: `TAKURI_PERF=1 npx playwright test perf` or
 * `make perf`. Results are attached to the test report.
 */

const THROTTLE = 6
const BUDGET = {
  keystrokeP95Ms: 120,
  viewSwitchMs: 800,
  memoryMB: 150,
  mapFrameP95Ms: 50,
  // The resource budgets below run at full speed and read the browser's own counters.
  idleCpuPct: 2, // measured 0.6
  typingCpuPct: 25, // measured 17 (eight keys a second, autosave on), budget about 1.5x
  heapGrowthPct: 10,
  sessionGrowthMB: 5, // measured 0
}

/** Count, median, 95th percentile and worst of a list of frame times. */
const stat = (list: { ms: number }[]) => {
  const d = list.map((f) => f.ms).toSorted((a, b) => a - b)
  return {
    count: d.length,
    p50: Math.round(d[Math.floor(d.length / 2)]),
    p95: Math.round(d[Math.floor(d.length * 0.95)]),
    max: Math.round(d[d.length - 1]),
  }
}

test.skip(!process.env.TAKURI_PERF, 'set TAKURI_PERF=1 to run performance budgets')

test('a long novel stays fast on a slow machine', async ({ app, page }) => {
  test.setTimeout(180_000)
  await app.open()

  await buildNovel(page)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
  const results: Record<string, unknown> = { throttle: `${THROTTLE}x` }

  await test.step('switch between screens', async () => {
    const views: Record<string, number> = {}
    for (const v of ['write', 'board', 'timeline', 'codex', 'atlas', 'plot', 'plot/plants', 'settings', '']) {
      views[v || 'home'] = await page.evaluate(async (view) => {
        const t0 = performance.now()
        location.hash = '#/' + view
        await new Promise((r) => setTimeout(r, 0))
        for (let i = 0; i < 200; i++) {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          if (document.querySelector('main') && !document.querySelector('main .skeleton')) break
        }
        return Math.round(performance.now() - t0)
      }, v)
      await page.waitForTimeout(300)
    }
    results.views = views
    for (const [view, ms] of Object.entries(views)) expect.soft(ms, `opening ${view}`).toBeLessThan(BUDGET.viewSwitchMs)
  })

  await test.step('type in the middle of the book', async () => {
    await page.evaluate(
      () => (location.hash = '#/write/' + window.__takuri!.useStore.getState().project!.chapters[30].id),
    )
    await page.waitForTimeout(2500)
    await page.click('.cm-content')
    await page.keyboard.press('ControlOrMeta+End')
    await page.evaluate(() => {
      const w = window as unknown as { takuriPerfEvents: PerformanceEventTiming[] }
      w.takuriPerfEvents = []
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => w.takuriPerfEvents.push(e as PerformanceEventTiming)),
      ).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
    })
    for (const ch of ' She walked on through the falling ash, counting her steps.') await page.keyboard.type(ch)
    await page.waitForTimeout(400)
    const typing = await page.evaluate(() => {
      const events = (window as unknown as { takuriPerfEvents: PerformanceEventTiming[] }).takuriPerfEvents
      const byInteraction = new Map<number, number>()
      for (const e of events) {
        if (!['keydown', 'keypress', 'beforeinput', 'input'].includes(e.name)) continue
        const id = e.interactionId || e.startTime
        byInteraction.set(id, Math.max(byInteraction.get(id) ?? 0, e.duration))
      }
      const d = [...byInteraction.values()].toSorted((a, b) => a - b)
      return { slowKeys: d.length, p50: d[Math.floor(d.length / 2)] ?? 0, p95: d[Math.floor(d.length * 0.95)] ?? 0 }
    })
    results.typing = typing
    expect.soft(typing.p95, 'keystroke p95 (ms)').toBeLessThan(BUDGET.keystrokeP95Ms)
  })

  await test.step('memory', async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const mb = await page.evaluate(() =>
      Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6),
    )
    results.memoryMB = mb
    expect.soft(mb, 'JS heap (MB)').toBeLessThan(BUDGET.memoryMB)
  })

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await test
    .info()
    .attach('performance.json', { body: JSON.stringify(results, null, 2), contentType: 'application/json' })
})

test('a 5,000 hex map pans and zooms smoothly on a slow machine', async ({ app, page }) => {
  test.setTimeout(120_000)
  await app.open()
  await page.evaluate(async () => {
    const actionsPath = '/src/lib/actions.ts'
    const mapPath = '/src/lib/atlas/tileMap.ts'
    const tilesPath = '/src/lib/atlas/tiles.ts'
    const hexPath = '/src/lib/atlas/hex.ts'
    const A = (await import(/* @vite-ignore */ actionsPath)) as typeof import('../src/lib/actions')
    const M = (await import(/* @vite-ignore */ mapPath)) as typeof import('../src/lib/atlas/tileMap')
    const T = (await import(/* @vite-ignore */ tilesPath)) as typeof import('../src/lib/atlas/tiles')
    const H = (await import(/* @vite-ignore */ hexPath)) as typeof import('../src/lib/atlas/hex')
    const terrain = T.TILES.filter((t) => t.layer === 'terrain')
    const features = T.TILES.filter((t) => t.layer === 'feature')
    const map = M.newTileMap('Big map')
    // 100 columns by 50 rows, terrain everywhere and a feature on every third hex.
    for (let row = 0; row < 50; row++)
      for (let col = 0; col < 100; col++) {
        const i = row * 100 + col
        map.cells[H.cellKey(col, row)] = {
          terrain: terrain[(col + row) % terrain.length].id,
          ...(i % 3 === 0 ? { feature: features[i % features.length].id } : {}),
        }
      }
    const p = A.blankProject('Perf Map')
    p.maps.push(map)
    const st = window.__takuri!.useStore.getState()
    await st.addProject(p)
    await st.openProject(p.id)
    location.hash = `#/atlas/${map.id}`
  })
  await expect(page.locator('.map-canvas > svg')).toBeVisible()
  await page.waitForTimeout(1500)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
  await page.evaluate(() => {
    const w = window as unknown as { frames: { ms: number; phase: string }[]; stop: boolean; phase: string }
    w.frames = []
    w.stop = false
    let last = performance.now()
    const tick = (t: number) => {
      w.frames.push({ ms: t - last, phase: w.phase })
      last = t
      if (!w.stop) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const box = (await page.locator('.map-canvas > svg').boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.move(cx, cy)
  const mark = (name: string) => page.evaluate((n) => ((window as unknown as { phase: string }).phase = n), name)
  await mark('zoom in')
  for (let i = 0; i < 25; i++) {
    await page.mouse.wheel(0, -120)
    await page.waitForTimeout(16)
  }
  await mark('zoom out')
  for (let i = 0; i < 25; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(16)
  }
  await mark('pan')
  await page.mouse.down()
  for (let i = 0; i < 60; i++) await page.mouse.move(cx + i * 6, cy + i * 3)
  await page.mouse.up()
  await page.waitForTimeout(300)
  const raw = await page.evaluate(() => {
    const w = window as unknown as { frames: { ms: number; phase: string }[]; stop: boolean }
    w.stop = true
    return w.frames.slice(1)
  })
  const frames = {
    ...stat(raw),
    byPhase: Object.fromEntries(['zoom in', 'zoom out', 'pan'].map((n) => [n, stat(raw.filter((f) => f.phase === n))])),
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  expect.soft(frames.p95, 'map zoom and pan frame p95 (ms)').toBeLessThan(BUDGET.mapFrameP95Ms)
  await test.info().attach('map-frames.json', {
    body: JSON.stringify({ throttle: `${THROTTLE}x`, hexes: 5000, ...frames }, null, 2),
    contentType: 'application/json',
  })
})

/** Megabytes with one decimal. */
const mb = (bytes: number) => Math.round(bytes / 1e5) / 10

/** Writes a result file into the test report. */
const report = async (name: string, data: unknown) => {
  process.stdout.write(`\nperf ${name} ${JSON.stringify(data)}\n`)
  await test.info().attach(name, { body: JSON.stringify(data, null, 2), contentType: 'application/json' })
}

test('an open story sits idle under 2% of one core', async ({ app, page }) => {
  test.setTimeout(180_000)
  const { cdp } = await openNovel(app, page)
  const cpu = await cpuShare(cdp, () => page.waitForTimeout(60_000))
  await report('idle-cpu.json', { seconds: 60, cpuPct: cpu })
  expect(cpu, 'main thread busy while idle (%)').toBeLessThan(BUDGET.idleCpuPct)
})

test('steady typing keeps the main thread mostly free', async ({ app, page }) => {
  test.setTimeout(180_000)
  const { cdp } = await openNovel(app, page)
  const cpu = await cpuShare(cdp, () => typeFor(page, 60))
  await app.saved()
  await report('typing-cpu.json', { seconds: 60, cpuPct: cpu })
  expect(cpu, 'main thread busy while typing (%)').toBeLessThan(BUDGET.typingCpuPct)
})

test('visiting every screen again and again leaks neither memory nor nodes', async ({ app, page }) => {
  test.setTimeout(300_000)
  const { cdp, chapters } = await openNovel(app, page)
  const first = await page.evaluate(() => window.__takuri!.useStore.getState().project!.id)
  const other = await page.evaluate(async () => {
    const actionsPath = '/src/lib/actions.ts'
    const A = (await import(/* @vite-ignore */ actionsPath)) as typeof import('../src/lib/actions')
    const second = A.blankProject('Second story')
    await window.__takuri!.useStore.getState().addProject(second)
    return second.id
  })
  const visit = { chapters, other, first }
  const sample = async (): Promise<Record<string, number>> => ({
    ...(await settled(cdp)),
    windowListeners: await globalListeners(cdp),
  })

  // The first laps load code and fill caches (the heap climbs, then levels off by about the 50th lap), so the
  // baseline is taken after three warm-up laps.
  for (let i = 0; i < 3; i++) await visitEverything(app, page, visit)
  const base = await sample()
  const lapHeapMB = [mb(base.JSHeapUsedSize)]
  for (let i = 0; i < 17; i++) {
    await visitEverything(app, page, visit)
    lapHeapMB.push(mb((await settled(cdp)).JSHeapUsedSize))
  }
  const end = await sample()
  await report('leaks.json', {
    lapHeapMB: { fromWarmUp: lapHeapMB },
    heapMB: { afterWarmUp: mb(base.JSHeapUsedSize), afterLap20: mb(end.JSHeapUsedSize) },
    domNodes: { afterWarmUp: base.Nodes, afterLap20: end.Nodes },
    listeners: { afterWarmUp: base.JSEventListeners, afterLap20: end.JSEventListeners },
    windowAndDocumentListeners: { afterWarmUp: base.windowListeners, afterLap20: end.windowListeners },
  })
  const heapLimit = base.JSHeapUsedSize * (1 + BUDGET.heapGrowthPct / 100)
  expect.soft(end.JSHeapUsedSize, 'JS heap after 20 laps').toBeLessThan(heapLimit)
  expect.soft(end.Nodes, 'DOM nodes after 20 laps').toBeLessThanOrEqual(base.Nodes)
  expect.soft(end.windowListeners, 'window and document listeners').toBeLessThanOrEqual(base.windowListeners)
})

test('three minutes of typing with autosave levels off in memory', async ({ app, page }) => {
  test.setTimeout(420_000)
  const { cdp } = await openNovel(app, page)
  const heap = [mb((await settled(cdp)).JSHeapUsedSize)]
  for (let i = 0; i < 6; i++) {
    await typeFor(page, 30)
    heap.push(mb((await settled(cdp)).JSHeapUsedSize))
  }
  await app.saved()
  const lastMinuteGrowth = Math.round((heap[6] - heap[4]) * 10) / 10
  await report('long-session.json', { heapMBEvery30s: heap, lastMinuteGrowthMB: lastMinuteGrowth })
  expect(lastMinuteGrowth, 'heap growth in the last minute (MB)').toBeLessThan(BUDGET.sessionGrowthMB)
})
