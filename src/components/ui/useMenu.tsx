import { useState } from 'react'
import { Menu, type MenuItem } from './Menu'

/**
 * Context menu state for one owner: `open` places it at a pointer event,
 * `openAt` below an element, and `node` must be rendered by the owner.
 */
export function useMenu() {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const open = (e: { clientX: number; clientY: number; preventDefault?: () => void }, items: MenuItem[]) => {
    e.preventDefault?.()
    setMenu({ x: e.clientX, y: e.clientY, items })
  }
  const openAt = (el: HTMLElement, items: MenuItem[]) => {
    const r = el.getBoundingClientRect()
    setMenu({ x: r.left, y: r.bottom + 6, items })
  }
  const node = menu ? <Menu {...menu} onClose={() => setMenu(null)} /> : null
  return { open, openAt, node }
}
