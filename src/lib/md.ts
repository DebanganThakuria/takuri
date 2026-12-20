import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { Project } from './types'
import { findEntityByName } from './actions'
import { routeHref } from './router'

marked.setOptions({ gfm: true, breaks: false })

/** The only inline style rendered Markdown may keep: a wiki link's colour. */
const WIKILINK_STYLE = /^--wl:#[0-9a-f]{3,8}$/i

DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName !== 'style') return
  const allowed = node.nodeName === 'A' && node.classList.contains('wikilink') && WIKILINK_STYLE.test(data.attrValue)
  if (!allowed) data.keepAttr = false
})

/** Markdown as sanitised HTML, with `[[wiki links]]` resolved against the story's codex. */
export function renderMarkdown(md: string, p?: Project | null): string {
  let src = md.replace(/%%[\s\S]*?%%/g, '')
  src = src.replace(/\[\[([^\]|#\n]+)(?:[|#]([^\]\n]*))?\]\]/g, (_m, name: string, shown?: string) => {
    const e = p ? findEntityByName(p, name) : undefined
    const label = escapeHtml(shown || name)
    if (!e) return `<span class="wikilink missing">${label}</span>`
    const style = WIKILINK_STYLE.test(`--wl:${e.color}`) ? ` style="--wl:${e.color}"` : ''
    return `<a class="wikilink"${style} href="${routeHref('codex', e.kind, e.id)}">${label}</a>`
  })
  const html = marked.parse(src, { async: false }) as string
  const clean = DOMPurify.sanitize(html, { ADD_ATTR: ['style'] })
  // Style "> TODO:" blockquotes as notes.
  return clean.replace(/<blockquote>\s*<p>TODO:?/g, '<blockquote class="todo"><p><strong>TODO</strong> ')
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
