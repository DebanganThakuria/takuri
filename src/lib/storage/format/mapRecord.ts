// Deciding how a file in maps/ is read, and reading a tile map without ever failing the whole story.

import type { TileMap } from '../../types'
import { readMapFile } from './mapFile'

/** `tiles` for a tile map (even one missing its tileset line), `image` for an older image map, `unreadable` otherwise. */
export function mapFileKind(text: string, data: Record<string, unknown>): 'tiles' | 'image' | 'unreadable' {
  if (typeof data.tileset === 'string' || (data.legend && typeof data.legend === 'object')) return 'tiles'
  if (/^##[ \t]+(terrain|features)[ \t]*$/im.test(text)) return Object.keys(data).length ? 'tiles' : 'unreadable'
  return Object.keys(data).length ? 'image' : 'unreadable'
}

/** Reads a tile map file; an unexpected error becomes a null map and a warning, never a thrown error. */
export function readTileMap(text: string): { map: TileMap | null; warnings: string[] } {
  try {
    return readMapFile(text)
  } catch (err) {
    return { map: null, warnings: [`the file could not be read (${(err as Error).message})`] }
  }
}
