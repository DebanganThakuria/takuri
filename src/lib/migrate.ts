// Bringing data saved by older versions up to date.

import { produce } from 'immer'
import { get as idbGet, set as idbSet, keys as idbKeys } from 'idb-keyval'
import type { Project } from './types'

/** Fills in fields added after a project was first saved. */
export function migrate(p: Project): Project {
  return produce(p, (d) => {
    d.writingLog ??= {}
    d.arcs ??= []
    d.plants ??= []
    d.maps ??= []
    d.boards ??= []
    d.lanes ??= []
    d.events ??= []
    d.powerSystems ??= []
    d.calendar ??= { unit: 'Year', eras: [] }
    d.dailyGoal ??= 1500
    for (const m of d.maps) {
      // Maps saved before tile maps existed have no kind and are image maps.
      ;(m as { kind?: string }).kind ??= 'image'
      m.journeys ??= []
    }
    // Keep chapter positions gap-free inside each volume.
    for (const v of d.volumes)
      d.chapters
        .filter((c) => c.volumeId === v.id)
        .toSorted((a, b) => a.order - b.order)
        .forEach((c, i) => (c.order = i))
    for (const c of d.chapters) {
      c.snapshots ??= []
      c.suggestions ??= []
    }
    for (const e of d.entities) {
      e.progression ??= []
      e.history ??= []
      e.fields ??= []
      e.aliases ??= []
      e.tags ??= []
    }
  })
}

/**
 * Takuri was first called Skein. Copy anything saved under the old names
 * (never deleting it) so existing stories and settings carry over.
 */
export async function migrateSkein() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!
      if (k.startsWith('skein:')) {
        const nk = 'takuri:' + k.slice(6)
        if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k)!)
      }
    }
    if (await idbGet('takuri:index')) return
    let copied = 0
    for (const k of await idbKeys()) {
      if (typeof k === 'string' && k.startsWith('skein:')) {
        await idbSet('takuri:' + k.slice(6), await idbGet(k))
        copied++
      }
    }
    if (copied) console.warn(`Takuri: carried over ${copied} saved items from Skein`)
  } catch (err) {
    console.warn('Could not carry over data saved under the old name', err)
  }
}
