import type { CSSProperties } from 'react'

/** The `--i` custom property that staggers a card's entrance animation. */
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties
