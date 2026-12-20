import type { Page } from '@playwright/test'
import { settle, type App, type SampleIds } from './fixtures'
import type { Screen } from './screens'

/**
 * Shared machinery for specs that visit every control on a screen: put the
 * sample story back, list the visible controls, and click one by label.
 */

export const CONTROLS =
  'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="switch"], input[type="checkbox"], input[type="radio"], summary'
export const OVERLAYS = '.modal, .menu, .picker, .switcher, .popover'

/** Remembers the sample story so `restore` can put it back between clicks. */
export async function saveSnapshot(page: Page) {
  await page.evaluate(() => {
    const st = window.__takuri!.useStore.getState()
    sessionStorage.setItem('e2e:snapshot', JSON.stringify({ project: st.project, settings: st.settings }))
  })
}

/** The open story and the list of stories as JSON, to tell whether anything changed. */
export function fingerprint(page: Page) {
  return page.evaluate(() => {
    const { project, projects } = window.__takuri!.useStore.getState()
    return JSON.stringify({ project, stories: projects.map((p) => p.id) })
  })
}

/** Puts the sample story and settings back and remounts the screen. */
export async function restore(app: App, screen: Screen, ids: SampleIds) {
  const { page } = app
  for (let i = 0; i < 3 && (await page.locator(`${OVERLAYS}, .palette`).count()); i++) {
    await page.keyboard.press('Escape')
    await settle(page)
  }
  await page.evaluate((shelf) => {
    const store = window.__takuri!.useStore
    const snapshot = JSON.parse(sessionStorage.getItem('e2e:snapshot')!)
    if (shelf) {
      store.getState().closeProject()
      store.setState({ settings: snapshot.settings, focusMode: false })
    } else {
      store.setState({ project: snapshot.project, settings: snapshot.settings, focusMode: false })
    }
    location.hash = '#/__reset'
  }, !!screen.shelf)
  await settle(page)
  await app.go(screen.hash(ids))
  await screen.prepare?.(page)
}

/**
 * Labels of the visible controls in scope, in document order. Each control is
 * tagged with `data-crawl-<tag>` so it can be clicked by position afterwards.
 * Relative times ("2 min ago") are dropped so labels stay stable.
 */
export function collect(page: Page, scope: string | undefined, tag: string, skipRail: boolean) {
  return page.evaluate(
    (args) => {
      const { controls } = args
      document.querySelectorAll(`[data-crawl-${args.tag}]`).forEach((e) => e.removeAttribute(`data-crawl-${args.tag}`))
      const roots = args.scope ? [...document.querySelectorAll(args.scope)] : [document.body]
      const labels: string[] = []
      const seen = new Set<Element>()
      for (const root of roots) {
        for (const el of root.querySelectorAll<HTMLElement>(controls)) {
          if (seen.has(el)) continue
          seen.add(el)
          if (
            (el as HTMLButtonElement).disabled ||
            !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
          )
            continue
          if (el.closest('.toasts') || el.closest('.react-flow__attribution') || (args.skipRail && el.closest('.rail')))
            continue
          const box = el.getBoundingClientRect()
          if (box.width < 2 || box.height < 2) continue
          const label = (el.getAttribute('aria-label') || el.title || el.innerText || el.className || el.tagName)
            .replace(/\s+/g, ' ')
            .replace(/(just now|yesterday|\d+\s*(s|m|min|mins|h|d|w)\b( ago)?)/gi, '')
            .trim()
            .slice(0, 40)
          el.setAttribute(`data-crawl-${args.tag}`, String(labels.length))
          labels.push(label)
        }
      }
      return labels
    },
    { scope, tag, skipRail, controls: CONTROLS },
  )
}

/**
 * Clicks the control that had label `labels[i]` (the n-th one with that label).
 * Returns whether an overlay opened, or null when the control was not there or
 * could not be clicked, for instance random name suggestions.
 */
export async function clickNth(
  page: Page,
  scope: string | undefined,
  tag: string,
  skipRail: boolean,
  labels: string[],
  i: number,
) {
  const index = await locate(page, scope, tag, skipRail, labels, i)
  if (index < 0) return null
  const before = await page.locator(OVERLAYS).count()
  try {
    await page.locator(`[data-crawl-${tag}="${index}"]`).click({ timeout: 2000 })
  } catch {
    return null
  }
  await settle(page)
  return (await page.locator(OVERLAYS).count()) > before
}

/**
 * Re-collects the controls and returns the current index of the one that had
 * label `labels[i]` (the n-th with that label), or -1 when it is gone.
 */
export async function locate(
  page: Page,
  scope: string | undefined,
  tag: string,
  skipRail: boolean,
  labels: string[],
  i: number,
) {
  const nth = labels.slice(0, i).filter((l) => l === labels[i]).length
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await settle(page)
    const now = await collect(page, scope, tag, skipRail)
    let seen = 0
    const index = now.findIndex((l) => l === labels[i] && seen++ === nth)
    if (index >= 0) return index
  }
  return -1
}

/**
 * File and folder pickers resolve as if the writer cancelled them. Run after the
 * library folder is chosen: Takuri keeps using that folder, so only later
 * pickers (changing the library, opening a story folder) are cancelled.
 */
export function stubPickers(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>
    w.showDirectoryPicker =
      w.showOpenFilePicker =
      w.showSaveFilePicker =
        async () => {
          throw new DOMException('The user aborted a request.', 'AbortError')
        }
    const click = HTMLInputElement.prototype.click
    HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
      if (this.type !== 'file') click.call(this)
    }
    HTMLInputElement.prototype.showPicker = () => undefined
  })
}
