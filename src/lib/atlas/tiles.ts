// Paperhex tile catalogue. Adding a set means re-running scripts/import-tiles.mjs and adding entries here.
// Reserved code: `..` is an empty hex in map files. `~~` is the sea, kept from the format's first draft.
import campfire from '../../assets/tiles/paperhex/campfire.png?url'
import cave1 from '../../assets/tiles/paperhex/cave-1.png?url'
import desertIsland from '../../assets/tiles/paperhex/desert-island.png?url'
import desertRock1 from '../../assets/tiles/paperhex/desert-rock-1.png?url'
import desertTent from '../../assets/tiles/paperhex/desert-tent.png?url'
import dirtBase from '../../assets/tiles/paperhex/dirt-base.png?url'
import frozenLake from '../../assets/tiles/paperhex/frozen-lake.png?url'
import grass1 from '../../assets/tiles/paperhex/grass-1.png?url'
import grassyHill1 from '../../assets/tiles/paperhex/grassy-hill-1.png?url'
import iceSpire from '../../assets/tiles/paperhex/ice-spire.png?url'
import ice from '../../assets/tiles/paperhex/ice.png?url'
import ironMountain1 from '../../assets/tiles/paperhex/iron-mountain-1.png?url'
import keep1 from '../../assets/tiles/paperhex/keep-1.png?url'
import krakenTentacle from '../../assets/tiles/paperhex/kraken-tentacle.png?url'
import lake1 from '../../assets/tiles/paperhex/lake-1.png?url'
import mountain1 from '../../assets/tiles/paperhex/mountain-1.png?url'
import palm1 from '../../assets/tiles/paperhex/palm-1.png?url'
import pillars from '../../assets/tiles/paperhex/pillars.png?url'
import pine1 from '../../assets/tiles/paperhex/pine-1.png?url'
import pyramid from '../../assets/tiles/paperhex/pyramid.png?url'
import sandBase from '../../assets/tiles/paperhex/sand-base.png?url'
import sandDune1 from '../../assets/tiles/paperhex/sand-dune-1.png?url'
import seaWaves1 from '../../assets/tiles/paperhex/sea-waves-1.png?url'
import sharpSeaRocks from '../../assets/tiles/paperhex/sharp-sea-rocks.png?url'
import snowMountain1 from '../../assets/tiles/paperhex/snow-mountain-1.png?url'
import snow from '../../assets/tiles/paperhex/snow.png?url'
import snowyGrassyHills from '../../assets/tiles/paperhex/snowy-grassy-hills.png?url'
import snowyHills from '../../assets/tiles/paperhex/snowy-hills.png?url'
import snowyPine1 from '../../assets/tiles/paperhex/snowy-pine-1.png?url'
import statueHead from '../../assets/tiles/paperhex/statue-head.png?url'
import town1 from '../../assets/tiles/paperhex/town-1.png?url'
import tundraGrass from '../../assets/tiles/paperhex/tundra-grass.png?url'
import tundraHouse from '../../assets/tiles/paperhex/tundra-house.png?url'
import whirlpool from '../../assets/tiles/paperhex/whirlpool.png?url'

/** Terrain fills the hex; a feature is drawn on a transparent hex over the terrain. */
export type TileLayer = 'terrain' | 'feature'

/** The layers of a hex in drawing order: terrain first, features over it. */
export const TILE_LAYERS: readonly TileLayer[] = ['terrain', 'feature']

/** Palette section a tile appears under. */
export type TileGroup = 'terrain' | 'water' | 'forests-mountains' | 'buildings'

/** One placeable tile. `code` is the two-character grid code, `id` the art file stem. */
export interface TileDef {
  code: string
  id: string
  name: string
  layer: TileLayer
  group: TileGroup
  src: string
}

/** Name of the tile set stored in map files. */
export const TILESET = 'paperhex'

/** Tile geometry in pixels at 256 px wide, measured from the opaque bounds of a terrain tile. */
export const TILE = { width: 256, height: 255, hexWidth: 206, hexHeight: 237, offsetX: 25, offsetY: 9 }

/** Every tile in the palette: the snow set, then the base, sea and desert sets. */
export const TILES: readonly TileDef[] = [
  { code: 'sn', id: 'snow', name: 'Snow', layer: 'terrain', group: 'terrain', src: snow },
  { code: 'ic', id: 'ice', name: 'Ice', layer: 'terrain', group: 'terrain', src: ice },
  { code: 'tu', id: 'tundra-grass', name: 'Tundra grass', layer: 'terrain', group: 'terrain', src: tundraGrass },
  { code: 'sh', id: 'snowy-hills', name: 'Snowy hills', layer: 'terrain', group: 'terrain', src: snowyHills },
  {
    code: 'sg',
    id: 'snowy-grassy-hills',
    name: 'Snowy grassy hills',
    layer: 'terrain',
    group: 'terrain',
    src: snowyGrassyHills,
  },
  { code: 'fl', id: 'frozen-lake', name: 'Frozen lake', layer: 'feature', group: 'water', src: frozenLake },
  {
    code: 'sp',
    id: 'snowy-pine-1',
    name: 'Snowy pines',
    layer: 'feature',
    group: 'forests-mountains',
    src: snowyPine1,
  },
  {
    code: 'sm',
    id: 'snow-mountain-1',
    name: 'Snow mountain',
    layer: 'feature',
    group: 'forests-mountains',
    src: snowMountain1,
  },
  { code: 'is', id: 'ice-spire', name: 'Ice spire', layer: 'feature', group: 'forests-mountains', src: iceSpire },
  { code: 'th', id: 'tundra-house', name: 'Tundra house', layer: 'feature', group: 'buildings', src: tundraHouse },
  { code: 'cf', id: 'campfire', name: 'Campfire', layer: 'feature', group: 'buildings', src: campfire },
  { code: 'gr', id: 'grass-1', name: 'Grassland', layer: 'terrain', group: 'terrain', src: grass1 },
  { code: 'dt', id: 'dirt-base', name: 'Dirt', layer: 'terrain', group: 'terrain', src: dirtBase },
  { code: 'sa', id: 'sand-base', name: 'Sand', layer: 'terrain', group: 'terrain', src: sandBase },
  { code: 'gh', id: 'grassy-hill-1', name: 'Grassy hills', layer: 'terrain', group: 'terrain', src: grassyHill1 },
  { code: 'du', id: 'sand-dune-1', name: 'Sand dunes', layer: 'terrain', group: 'terrain', src: sandDune1 },
  { code: '~~', id: 'sea-waves-1', name: 'Sea', layer: 'terrain', group: 'water', src: seaWaves1 },
  { code: 'wp', id: 'whirlpool', name: 'Whirlpool', layer: 'terrain', group: 'water', src: whirlpool },
  { code: 'sr', id: 'sharp-sea-rocks', name: 'Sea rocks', layer: 'terrain', group: 'water', src: sharpSeaRocks },
  { code: 'kr', id: 'kraken-tentacle', name: 'Kraken', layer: 'terrain', group: 'water', src: krakenTentacle },
  { code: 'di', id: 'desert-island', name: 'Island', layer: 'terrain', group: 'water', src: desertIsland },
  { code: 'lk', id: 'lake-1', name: 'Lake', layer: 'feature', group: 'water', src: lake1 },
  { code: 'pi', id: 'pine-1', name: 'Pines', layer: 'feature', group: 'forests-mountains', src: pine1 },
  { code: 'pa', id: 'palm-1', name: 'Palms', layer: 'feature', group: 'forests-mountains', src: palm1 },
  { code: 'mo', id: 'mountain-1', name: 'Mountain', layer: 'feature', group: 'forests-mountains', src: mountain1 },
  {
    code: 'im',
    id: 'iron-mountain-1',
    name: 'Iron mountain',
    layer: 'terrain',
    group: 'forests-mountains',
    src: ironMountain1,
  },
  {
    code: 'dr',
    id: 'desert-rock-1',
    name: 'Desert rocks',
    layer: 'feature',
    group: 'forests-mountains',
    src: desertRock1,
  },
  { code: 'ke', id: 'keep-1', name: 'Keep', layer: 'feature', group: 'buildings', src: keep1 },
  { code: 'to', id: 'town-1', name: 'Town', layer: 'feature', group: 'buildings', src: town1 },
  { code: 'cv', id: 'cave-1', name: 'Cave', layer: 'feature', group: 'buildings', src: cave1 },
  { code: 'te', id: 'desert-tent', name: 'Tent', layer: 'feature', group: 'buildings', src: desertTent },
  { code: 'pl', id: 'pillars', name: 'Ruined pillars', layer: 'feature', group: 'buildings', src: pillars },
  { code: 'py', id: 'pyramid', name: 'Pyramid', layer: 'feature', group: 'buildings', src: pyramid },
  { code: 'hd', id: 'statue-head', name: 'Statue head', layer: 'feature', group: 'buildings', src: statueHead },
]

/** Find a tile by its two-character grid code. */
export function tileByCode(code: string): TileDef | undefined {
  return TILES.find((t) => t.code === code)
}

/** Find a tile by its art file stem. */
export function tileById(id: string): TileDef | undefined {
  return TILES.find((t) => t.id === id)
}
