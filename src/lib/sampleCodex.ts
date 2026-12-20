// The sample story's codex: its locations, characters, items, factions and lore, with their progression.

import { newEntity } from './actions'
import type { Chapter, Project } from './types'
import { uid } from './util'

/** The sample chapters other parts of the sample refer to. */
export type SampleChapters = Record<'c1' | 'c2' | 'c3' | 'c4' | 'c5', Chapter>

/** The codex entries other parts of the sample refer to. */
export type SampleCast = ReturnType<typeof addSampleCodex>

/** Add the sample story's codex to `p` and return the entries other parts of the sample refer to. */
export function addSampleCodex(p: Project, chapters: SampleChapters, kindlingId: string) {
  const { c1, c2, c3, c5 } = chapters
  const emberfall = newEntity('location', 'Emberfall', {
    summary: 'Capital of Varrow. Lantern-lit, ash-dusted, never quite dark.',
    color: '#E8875B',
  })
  const varrow = newEntity('location', 'Varrow', {
    summary: 'The kingdom. Ruled by House Ashe for nine centuries.',
    color: '#B98A5E',
  })
  emberfall.parentId = varrow.id
  const archive = newEntity('location', 'Lantern Archive', {
    summary: 'Copper-domed hall where memories hang in glass.',
    color: '#E3B04B',
    parentId: emberfall.id,
  })
  const saltmere = newEntity('location', 'Saltmere Marshes', {
    summary: 'Fog, reeds and drowned villages. Nothing is remembered there for long.',
    color: '#4DB3A0',
    parentId: varrow.id,
  })
  const gloam = newEntity('location', 'Gloamspire', {
    summary: 'The Hollow Queen’s tower on the Isle of Gloam.',
    color: '#8D7BE0',
  })

  const sefa = newEntity('character', 'Sefa Marrow', {
    summary: 'Ash-blooded orphan. Burns her own memories into fire.',
    role: 'Protagonist',
    color: '#D9616B',
    aliases: ['Sefa'],
    tags: ['kindler', 'POV'],
    parentId: emberfall.id,
    powerSystemId: kindlingId,
    fields: [
      { key: 'Age', value: '17' },
      { key: 'Eyes', value: 'Grey, she thinks' },
      { key: 'Wants', value: 'To stop losing people' },
      { key: 'Fears', value: 'Forgetting Tamsin' },
    ],
    body: '## Voice\nDry, watchful, funny when scared.\n\n## Arc\nFrom spending memories carelessly to choosing what she is willing to lose.',
    progression: [
      {
        id: uid('pr'),
        chapterId: c1.id,
        tier: 0,
        stats: { Will: 3, Memory: 8, Control: 1 },
        note: 'Burns her mother’s face.',
      },
      {
        id: uid('pr'),
        chapterId: c2.id,
        tier: 1,
        stats: { Will: 4, Memory: 7, Control: 3 },
        note: 'First lesson with Oduya.',
      },
      {
        id: uid('pr'),
        chapterId: c3.id,
        tier: 1,
        stats: { Will: 6, Memory: 7, Control: 4 },
        note: 'Refuses to burn Tamsin.',
      },
      {
        id: uid('pr'),
        chapterId: c5.id,
        tier: 2,
        stats: { Will: 7, Memory: 5, Control: 6 },
        note: 'Breakthrough in the marsh.',
      },
    ],
  })
  const oduya = newEntity('character', 'Oduya Kest', {
    summary: 'Archivist of the Lantern. Missing a finger she will not explain.',
    role: 'Mentor',
    color: '#E3B04B',
    aliases: ['Oduya', 'the Archivist'],
    parentId: archive.id,
    powerSystemId: kindlingId,
    fields: [
      { key: 'Age', value: '71' },
      { key: 'Secret', value: 'Trained the Hollow Queen' },
    ],
    progression: [{ id: uid('pr'), chapterId: c1.id, tier: 4, stats: { Will: 9, Memory: 4, Control: 9 } }],
  })
  const tamsin = newEntity('character', 'Tamsin Reed', {
    summary: 'Cartographer’s apprentice. Sefa’s anchor. Talks too fast.',
    role: 'Deuteragonist',
    color: '#4DB3A0',
    aliases: ['Tamsin', 'Tam'],
    parentId: emberfall.id,
  })
  const corvin = newEntity('character', 'Corvin Ashe', {
    summary: 'Heir to the Ashen Crown. Burns without flinching.',
    role: 'Rival',
    color: '#C46FB0',
    aliases: ['Corvin', 'the Prince'],
    powerSystemId: kindlingId,
    progression: [
      { id: uid('pr'), chapterId: c1.id, tier: 2, stats: { Will: 8, Memory: 6, Control: 7 } },
      { id: uid('pr'), chapterId: c3.id, tier: 2, stats: { Will: 8, Memory: 5, Control: 8 } },
    ],
  })
  const queen = newEntity('character', 'The Hollow Queen', {
    summary: 'Collects the kingdom’s past. Remembers nothing of her own.',
    role: 'Antagonist',
    color: '#8D7BE0',
    aliases: ['the Queen', 'Hollow Queen'],
    parentId: gloam.id,
    status: 'unknown',
  })
  const crown = newEntity('item', 'The Ashen Crown', {
    summary: 'Iron circlet that drinks the memories of whoever wears it.',
    color: '#9AA0A8',
  })
  const compass = newEntity('item', 'Northless', {
    summary: 'Tamsin’s compass. Has never once pointed north.',
    color: '#5A9FD6',
    aliases: ['the compass'],
  })
  const order = newEntity('faction', 'Order of the Lantern', {
    summary: 'Archivists who bottle memories before they are lost.',
    color: '#E3B04B',
    memberIds: [oduya.id, sefa.id],
  })
  const house = newEntity('faction', 'House Ashe', {
    summary: 'Royal house of Varrow.',
    color: '#C46FB0',
    memberIds: [corvin.id],
  })
  const hollowed = newEntity('faction', 'The Hollowed', {
    summary: 'People emptied of every memory. They follow the Queen.',
    color: '#9AA0A8',
  })
  const kindLore = newEntity('lore', 'Kindling', {
    summary: 'Memory becomes fire. The bigger the memory, the bigger the flame.',
    color: '#E8875B',
    body: '## Rules\n1. A kindler can only burn memories they hold.\n2. A burned memory never returns.\n3. Blaze-tier kindlers can burn *other people’s* memories.\n\n## Costs\nSee [[Sefa Marrow]] for the personal cost on the page.',
  })
  c1.povId = sefa.id
  c2.povId = sefa.id
  c3.povId = sefa.id
  p.entities.push(
    sefa,
    oduya,
    tamsin,
    corvin,
    queen,
    varrow,
    emberfall,
    archive,
    saltmere,
    gloam,
    crown,
    compass,
    order,
    house,
    hollowed,
    kindLore,
  )
  return { sefa, oduya, tamsin, corvin, queen, crown, emberfall, saltmere, gloam }
}
