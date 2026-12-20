// Syllable-based fantasy name generator with a few distinct "cultures".
// Deterministic pieces, random combination: good for sparking ideas.

/** The name generator's styles, each with the syllables it builds names from. */
export const NAME_STYLES = {
  ember: {
    label: 'Ember (soft, warm)',
    start: ['Se', 'Ma', 'Ili', 'Ta', 'Ora', 'Ve', 'Ka', 'Ny', 'Sa', 'Ama', 'Lio', 'Ree', 'Fen', 'Cal', 'Iso', 'Bri'],
    mid: ['ra', 'li', 'mi', 'nae', 'sha', 'le', 'ro', 'vi', 'na', 'ri', 'thi', 'el'],
    end: ['fa', 'ra', 'lin', 'wen', 'ra', 'sa', 'ne', 'mira', 'vel', 'is', 'ys', 'ah'],
  },
  iron: {
    label: 'Iron (hard, northern)',
    start: ['Kor', 'Brann', 'Thr', 'Gor', 'Var', 'Hald', 'Drak', 'Sk', 'Ulf', 'Ragn', 'Tor', 'Grim'],
    mid: ['a', 'e', 'o', 'u', 'ar', 'ul', 'ek', 'og'],
    end: ['vin', 'mund', 'gar', 'rik', 'nar', 'heim', 'dor', 'stad', 'bjorn', 'ulf', 'ak'],
  },
  silk: {
    label: 'Silk (eastern, flowing)',
    start: ['Lan', 'Mei', 'Shu', 'Jin', 'Ren', 'Xiao', 'Yun', 'Lian', 'Qing', 'Hai', 'Su', 'Feng'],
    mid: ['', '', 'a', 'o'],
    end: [' Yue', ' Lin', ' Wei', ' Xu', ' Han', ' Ming', ' Zhen', ' Rui', ' Hua', ' Tian', ' Jun', ' Lan'],
  },
  sand: {
    label: 'Sand (desert, old)',
    start: ['Az', 'Kha', 'Sar', 'Jah', 'Nef', 'Zu', 'Ish', 'Ama', 'Tal', 'Rash', 'Med', 'Ok'],
    mid: ['a', 'i', 'ra', 'el', 'ha', 'ru'],
    end: ['im', 'ra', 'zad', 'mir', 'tep', 'sun', 'yah', 'et', 'ar', 'hal', 'ena'],
  },
  fae: {
    label: 'Fae (airy, strange)',
    start: ['Ae', 'Syl', 'Thae', 'Elo', 'Cae', 'Ilv', 'Ny', 'Wy', 'Oe', 'Lir', 'Fae', 'Vae'],
    mid: ['la', 'ri', 'th', 'lu', 'ae', 'wy', 'sse', 'ny'],
    end: ['wyn', 'riel', 'thas', 'lith', 'aen', 'ys', 'ielle', 'orn', 'iel', 'ae'],
  },
  dark: {
    label: 'Dark (villains, ruins)',
    start: ['Mor', 'Vex', 'Nyx', 'Sha', 'Zar', 'Mal', 'Xer', 'Dra', 'Vor', 'Grav', 'Ob', 'Ky'],
    mid: ['ith', 'a', 'u', 'ar', 'ex', 'or', 'y'],
    end: ['goth', 'thrax', 'zul', 'veth', 'mora', 'kul', 'nox', 'is', 'rax', 'eth', 'ul'],
  },
}

/** The id of a name style. */
export type NameStyle = keyof typeof NAME_STYLES

const PLACE_END = [
  'hold',
  'fall',
  'mere',
  'reach',
  'wick',
  'spire',
  'gate',
  'moor',
  'vale',
  'haven',
  'ford',
  'crest',
  'march',
  'deep',
]
const PLACE_PRE = [
  'Ash',
  'Thorn',
  'Salt',
  'Gloam',
  'Ember',
  'Raven',
  'Iron',
  'Hollow',
  'Mist',
  'Stone',
  'Wolf',
  'Silver',
  'Black',
  'Sun',
  'Glass',
  'Bram',
]

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]

function generateName(style: NameStyle, kind: 'person' | 'place' = 'person'): string {
  if (kind === 'place' && Math.random() < 0.5) return pick(PLACE_PRE) + pick(PLACE_END)
  const s = NAME_STYLES[style]
  const parts = [pick(s.start)]
  if (Math.random() < 0.55) parts.push(pick(s.mid))
  parts.push(pick(s.end))
  let n = parts.join('')
  n = n.replace(/(.)\1\1/g, '$1$1')
  return n.charAt(0).toUpperCase() + n.slice(1)
}

/** `count` made-up names of a style, for a person or a place. */
export function generateNames(style: NameStyle, count = 12, kind: 'person' | 'place' = 'person') {
  const set = new Set<string>()
  let guard = 0
  while (set.size < count && guard++ < 200) set.add(generateName(style, kind))
  return [...set]
}
