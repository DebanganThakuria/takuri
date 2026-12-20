import type { ThemeId } from '../../lib/types'

/** The colour themes, each with swatches for its preview card: page, panel, accent, accent 2, ink. */
export const THEMES: { id: ThemeId; name: string; note: string; colors: string[] }[] = [
  {
    id: 'sepia',
    name: 'Sepia',
    note: 'Old paper, sienna ink',
    colors: ['#f1e6d4', '#faf3e7', '#a2522b', '#c08a3e', '#3a2817'],
  },
  {
    id: 'sepia-night',
    name: 'Sepia Night',
    note: 'Lamplight on walnut',
    colors: ['#1d1610', '#2d231a', '#d9a066', '#c7774a', '#f0e2cc'],
  },
  {
    id: 'salt',
    name: 'Salt',
    note: 'Deep blue, white, pink',
    colors: ['#0b1b45', '#14295f', '#f3bccc', '#fce4eb', '#ffffff'],
  },
  {
    id: 'wine',
    name: 'Wine',
    note: 'Deep plum, saffron light',
    colors: ['#1d1318', '#2c1e26', '#f2a54a', '#ea7461', '#f6e8df'],
  },
  {
    id: 'hearth',
    name: 'Hearth',
    note: 'Walnut and firelight',
    colors: ['#19140f', '#2a2118', '#ecb04a', '#e5794a', '#f5eadb'],
  },
  {
    id: 'dusk',
    name: 'Dusk',
    note: 'Violet evening, peach',
    colors: ['#1a1624', '#282236', '#f6a07e', '#e879a8', '#f3ebf6'],
  },
  {
    id: 'rosewater',
    name: 'Rosewater',
    note: 'Soft rose, madder ink',
    colors: ['#fbf1ee', '#ffffff', '#b3412f', '#d9872f', '#351f25'],
  },
  {
    id: 'meadow',
    name: 'Sunlit',
    note: 'Linen, terracotta, moss',
    colors: ['#f6f1e9', '#fffdf9', '#a24b22', '#4f8a55', '#2f2618'],
  },
]
