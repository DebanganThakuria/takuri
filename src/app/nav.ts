import { BookUser, ChartGantt, House, Map as MapIcon, PenLine, Spline, Waypoints } from 'lucide-react'

/** The story screens in rail order; Alt+1 to Alt+7 follow the same order. */
export const NAV = [
  { id: 'home', label: 'Home', icon: House, key: '1' },
  { id: 'write', label: 'Write', icon: PenLine, key: '2' },
  { id: 'board', label: 'Board', icon: Waypoints, key: '3' },
  { id: 'timeline', label: 'Timeline', icon: ChartGantt, key: '4' },
  { id: 'codex', label: 'Codex', icon: BookUser, key: '5' },
  { id: 'atlas', label: 'Atlas', icon: MapIcon, key: '6' },
  { id: 'plot', label: 'Plot', icon: Spline, key: '7' },
] as const
