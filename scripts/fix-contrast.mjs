// Nudges each theme's faint text (--text-3), secondary text (--text-2) and
// accent so they reach WCAG AA (4.5:1, with a small margin) on every surface
// they are drawn on. Hue is kept; only lightness moves.
// Usage: node scripts/fix-contrast.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs'

const FILE = new URL('../src/styles/base.css', import.meta.url)
const TARGET = 4.6
const css = readFileSync(FILE, 'utf8')

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (c) =>
  '#' +
  c
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
const lum = (c) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].toSorted((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
const blend = (fg, alpha, bg) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha))
/** Moves a colour toward black or white in small steps until it passes on every background. */
const fix = (color, backgrounds, dark) => {
  let c = color
  for (let i = 0; i < 60 && Math.min(...backgrounds.map((b) => ratio(c, b))) < TARGET; i++) {
    c = dark ? c.map((v) => v + (255 - v) * 0.04) : c.map((v) => v * 0.96)
  }
  return c
}

let out = css
for (const m of css.matchAll(/\[data-theme='([\w-]+)'\] \{([^}]*)\}/g)) {
  const [block, theme, body] = m
  const get = (name) => body.match(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'i'))?.[1]
  const dark = !/color-scheme: light/.test(body)
  const surfaces = ['bg', 'bg-2', 'surface', 'surface-2', 'surface-3'].map(get).filter(Boolean).map(hex)
  const soft = body.match(/--accent-soft: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/)
  const softOn = soft ? surfaces.map((s) => blend([+soft[1], +soft[2], +soft[3]], +soft[4], s)) : []
  let next = block
  const report = []
  for (const [name, bgs] of [
    ['text-3', surfaces],
    ['text-2', surfaces],
    ['accent', [...surfaces.slice(0, 3), ...softOn]],
  ]) {
    const before = get(name)
    if (!before) continue
    const after = toHex(fix(hex(before), bgs, dark))
    if (after !== before) {
      next = next.replace(`--${name}: ${before}`, `--${name}: ${after}`)
      report.push(`${name} ${before} → ${after}`)
    }
  }
  out = out.replace(block, next)
  process.stdout.write(`${theme.padEnd(12)} ${report.join(', ') || 'ok'}\n`)
}
if (process.argv.includes('--write')) writeFileSync(FILE, out)
