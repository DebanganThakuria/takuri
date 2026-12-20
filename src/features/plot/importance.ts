import type { Plant } from '../../lib/types'

/** Label and line weight for each importance a plant can have. */
export const IMPORTANCE: Record<Plant['importance'], { label: string; w: number }> = {
  minor: { label: 'Minor', w: 2 },
  major: { label: 'Major', w: 3.5 },
  critical: { label: 'Critical', w: 5 },
}
