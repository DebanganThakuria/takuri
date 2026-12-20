import { customAlphabet } from 'nanoid'

const nano = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10)
/** A new id: ten random lowercase letters and digits, with an optional `prefix_`. */
export const uid = (prefix = '') => (prefix ? `${prefix}_${nano()}` : nano())

/** The current time in milliseconds. */
export const now = () => Date.now()

/** Words in Markdown text, leaving out code blocks, comments and formatting marks. */
export function countWords(text: string): number {
  if (!text) return 0
  const stripped = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (_m, a, _b, c) => c || a)
    .replace(/[#>*_`~-]+/g, ' ')
  const m = stripped.match(/[\p{L}\p{N}'’]+/gu)
  return m ? m.length : 0
}

/** Today's date as `YYYY-MM-DD` in the writer's time zone. */
export const today = () => toISODate(new Date())
/** A date as `YYYY-MM-DD` in the writer's time zone. */
export function toISODate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** How long ago a time was, in a few words ("3 h ago"). */
export function relTime(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} d ago`
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A file-name safe version of a name: lowercase, ASCII, dashes, at most 60 characters. */
export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'untitled'
  )
}

/** `v` limited to the range `a` to `b`. */
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** A number with the reader's thousands separators. */
export function fmtNum(n: number) {
  return n.toLocaleString()
}

/** One or two capital letters for an avatar. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Pleasant warm-leaning palette used for entities, lanes and threads. */
export const SWATCHES = [
  '#E8875B', // ember
  '#E3B04B', // saffron
  '#D9616B', // madder
  '#C46FB0', // orchid
  '#8D7BE0', // iris
  '#5A9FD6', // lake
  '#4DB3A0', // jade
  '#8BBF5A', // moss
  '#B98A5E', // walnut
  '#9AA0A8', // ash
]

/** A swatch chosen by hashing `seed`, so a name always gets the same colour. */
export function pickColor(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return SWATCHES[h % SWATCHES.length]
}

/** Delays `fn` until `ms` have passed without a call; `flush` cancels a pending call. */
export function debounce<T extends (...a: never[]) => void>(fn: T, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined
  const d = (...a: Parameters<T>) => {
    if (t) clearTimeout(t)
    t = setTimeout(() => fn(...a), ms)
  }
  d.flush = () => {
    if (t) clearTimeout(t)
  }
  return d
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.addEventListener('load', () => res(String(r.result)))
    r.addEventListener('error', () => rej(r.error))
    r.readAsDataURL(file)
  })
}

/** Downscale big images so projects stay light in IndexedDB. */
export async function imageToDataURL(file: File, maxSide = 2400, quality = 0.86): Promise<string> {
  const src = await readFileAsDataURL(file)
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return src
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image()
    i.addEventListener('load', () => res(i))
    i.addEventListener('error', rej)
    i.src = src
  })
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  if (scale === 1 && file.size < 900_000) return src
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/webp', quality)
}

/** Offer data to the writer as a file download. */
export function download(name: string, data: Blob | string, type = 'text/plain') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** `n` and the noun in the right number: "1 stop", "2 stops". */
export function plural(n: number, one: string, many = one + 's') {
  return `${fmtNum(n)} ${n === 1 ? one : many}`
}

/** Convert straight quotes to typographic ones. */
export function smarten(text: string) {
  return text
    .replace(/(^|[\s([{\u2014\u2013-])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([{\u2014\u2013-])'/g, '$1‘')
    .replace(/'/g, '’')
}

/** Whether a key event's target is somewhere the writer types, so a shortcut must leave the key alone. */
export function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    !!target.closest('.cm-editor')
  )
}
