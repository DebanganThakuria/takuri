// The data model of maps: the older image maps and the hex tile maps.

/** A pin on an image map, placed by fractions of the picture's width and height. */
export interface MapPin {
  id: string
  x: number // 0..1 relative to image
  y: number
  label: string
  locationId?: string
  color?: string
}

/** A character's route over an image map, through its pins. */
export interface Journey {
  id: string
  entityId: string
  pinIds: string[]
  color: string
}

/** A legacy map: an uploaded image with pins and journeys. */
export interface ImageMap {
  kind: 'image'
  id: string
  name: string
  image?: string
  pins: MapPin[]
  journeys: Journey[]
}

/** What sits on one hex: terrain and a feature layer, by tile id (or by raw code for an unknown tile). */
export interface TileCell {
  terrain?: string
  feature?: string
}

/** A hex linked to a codex location; `at` is an axial key "q,r". */
export interface MapPlace {
  at: string
  locationId: string
  /** Front matter fields Takuri does not know, kept so a save writes them back. */
  rest?: Record<string, unknown>
}

/** A free text label on a hex. */
export interface MapLabel {
  id: string
  at: string
  text: string
  /** Front matter fields Takuri does not know, kept so a save writes them back. */
  rest?: Record<string, unknown>
}

/** What can run along the side of a hex. */
export type EdgeKind = 'river' | 'road'

/** What lies between hexes; each hex owns the sides e, ne and nw. */
export interface MapEdge {
  at: string
  side: 'e' | 'ne' | 'nw'
  river?: boolean
  road?: boolean
  /** Front matter fields Takuri does not know, kept so a save writes them back. */
  rest?: Record<string, unknown>
}

/** A character's route over a tile map; stops are location ids and may repeat. */
export interface TileJourney {
  id: string
  entityId: string
  color: string
  stops: string[]
  /** Front matter fields Takuri does not know, kept so a save writes them back. */
  rest?: Record<string, unknown>
}

/** A hex tile map. Cells are keyed by axial "q,r". */
export interface TileMap {
  kind: 'tiles'
  id: string
  name: string
  tileset: string
  cells: Record<string, TileCell>
  places: MapPlace[]
  labels: MapLabel[]
  edges: MapEdge[]
  journeys: TileJourney[]
  /** Cells whose tile code was not in the file's legend, kept raw so they are written back unchanged. */
  unknown?: Record<string, TileCell>
  /** Front matter keys Takuri does not know, written back unchanged. */
  rest?: Record<string, unknown>
  /** Text before the first heading (heading '') and sections Takuri does not know, in file order. */
  extraSections?: { heading: string; text: string }[]
}

/** Either kind of map. */
export type WorldMap = TileMap | ImageMap
