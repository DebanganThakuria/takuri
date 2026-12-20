// Maintainer-only: import Paperhex tile zips into src/assets/tiles/paperhex.
// Usage: node scripts/import-tiles.mjs <dir-of-zips>
// Nothing from a zip is ever executed: entries are read as bytes, must be PNG, and are downscaled by sips.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(fileURLToPath(import.meta.url), '../../src/assets/tiles/paperhex')
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const TILE_WIDTH_PX = '256'

const dir = process.argv[2]
if (!dir) {
  console.error('Usage: node scripts/import-tiles.mjs <dir-of-zips>')
  process.exit(1)
}

mkdirSync(OUT, { recursive: true })
const work = mkdtempSync(join(tmpdir(), 'paperhex-'))
const written = []
const rejected = []

/** Why an archive entry must not be imported, or null when it is a plain PNG file. */
function rejectionOf(name, symlinks) {
  const unsafe = name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')
  if (unsafe) return 'unsafe path'
  if (symlinks.has(name)) return 'symlink'
  if (!name.toLowerCase().endsWith('.png')) return 'not a PNG'
  return null
}

for (const zip of readdirSync(dir)
  .filter((f) => /^paperhex-.*\.zip$/.test(f))
  .toSorted()) {
  const path = join(dir, zip)
  // Symlinks show as "l" in the mode column of the zipinfo listing.
  const symlinks = new Set(
    execFileSync('unzip', ['-Z', path], { encoding: 'utf8' })
      .split('\n')
      .filter((l) => l.startsWith('l'))
      .map((l) => l.split(/\s+/).slice(9).join(' ')),
  )
  const names = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' }).split('\n').filter(Boolean)
  for (const name of names) {
    if (name.endsWith('/')) continue
    const rejectReason = rejectionOf(name, symlinks)
    if (rejectReason) {
      rejected.push(`${zip}: ${name} (${rejectReason})`)
      continue
    }
    const bytes = execFileSync('unzip', ['-p', path, name], { maxBuffer: 64 * 1024 * 1024 })
    if (!bytes.subarray(0, 8).equals(SIGNATURE)) {
      rejected.push(`${zip}: ${name} (bad PNG signature)`)
      continue
    }
    const id = basename(name, '.png').toLowerCase()
    const extracted = join(work, `${id}.png`)
    writeFileSync(extracted, bytes)
    execFileSync('sips', ['-Z', TILE_WIDTH_PX, extracted, '--out', join(OUT, `${id}.png`)], { stdio: 'ignore' })
    written.push(id)
  }
}
rmSync(work, { recursive: true, force: true })

console.warn(`Wrote ${written.length} tiles to ${OUT}`)
for (const id of written) console.warn(`  ${id}`)
if (rejected.length) {
  console.error(`Rejected ${rejected.length}:`)
  for (const r of rejected) console.error(`  ${r}`)
  process.exit(1)
}
