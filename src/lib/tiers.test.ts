import { describe, expect, it } from 'vitest'
import { produce } from 'immer'
import { moveTier, removeTier } from './actions'
import { sampleProject } from './sample'

/** The sample story with one character at tiers 0 to 3 of its power system. */
function withProgress() {
  const p = sampleProject()
  const sys = p.powerSystems[0]
  const hero = p.entities.find((e) => e.kind === 'character')!
  hero.powerSystemId = sys.id
  hero.progression = [0, 1, 2, 3].map((tier) => ({ id: `pr${tier}`, tier, stats: {} }))
  return { p, sys, hero }
}

describe('changing the tiers of a power system', () => {
  it('keeps progress entries on the same tiers when one moves', () => {
    const { p, sys, hero } = withProgress()
    const names = sys.tiers.map((t) => t.name)
    const next = produce(p, (d) => moveTier(d, sys.id, 3, 1))
    const after = next.powerSystems[0].tiers.map((t) => t.name)
    expect(after).toEqual([names[0], names[3], names[1], names[2]].concat(names.slice(4)))
    const steps = next.entities.find((e) => e.id === hero.id)!.progression
    expect(steps.map((s) => after[s.tier!])).toEqual(names.slice(0, 4))
  })

  it('clears the tier of entries at a removed tier and moves later ones down', () => {
    const { p, sys, hero } = withProgress()
    const next = produce(p, (d) => removeTier(d, sys.id, 1))
    expect(next.entities.find((e) => e.id === hero.id)!.progression.map((s) => s.tier)).toEqual([0, undefined, 1, 2])
  })
})
