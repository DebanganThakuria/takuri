import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * The single-file build (`npm run build:single`), the way a writer double-clicks
 * it. Runs only when release/Takuri.html exists. Its strict Content Security
 * Policy must not block anything the app needs.
 */

const RELEASE = resolve('release/Takuri.html')

test.skip(!existsSync(RELEASE), 'run `npm run build:single` first')

/** Collects console messages about blocked content. */
function watchBlocked(page: Page) {
  const blocked: string[] = []
  page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && blocked.push(m.text()))
  return blocked
}

test('Takuri.html opens from disk and asks for the library folder', async ({ page }) => {
  const blocked = watchBlocked(page)
  await page.goto(pathToFileURL(RELEASE).href)
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Choose where Takuri keeps your stories' })).toBeVisible()
  expect(blocked).toEqual([])
})

// The browser's private file system, which stands in for the folder picker, is
// not available to file:// pages, so the writing flow runs on the same file
// served from a local address.
test('Takuri.html keeps a story in its folder across reloads', async ({ page }) => {
  const blocked = watchBlocked(page)
  const html = readFileSync(RELEASE)
  await page.route('http://localhost:5199/**', (route) => route.fulfill({ body: html, contentType: 'text/html' }))
  await page.goto('http://localhost:5199/Takuri.html')
  await page.getByRole('button', { name: 'Choose a folder' }).click()
  await page.getByRole('button', { name: /sample/i }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  await page.locator('a.rail-item', { hasText: 'Write' }).click()
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('\n\nWritten in the release build.')
  await expect(page.locator('.save-state.ok')).toBeVisible({ timeout: 10_000 })
  await page.reload()
  await page.locator('a.rail-item', { hasText: 'Write' }).click()
  await expect(page.locator('.cm-content')).toContainText('Written in the release build.')
  expect(blocked).toEqual([])
})
