# Atlas map maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the image-and-pins Atlas with a hex tile map maker: an empty grid that grows as the writer paints Paperhex tiles from a side palette, with swap and delete, glowing location markers, journeys and labels, saved as readable Markdown.

**Architecture:** Pure modules first (hex maths, tile catalogue, map file format), each unit tested, then the store and storage integration, then the SVG canvas, then the screen. In memory a map is a sparse table keyed by axial `"q,r"`; on disk it is text grids in odd-r offset coordinates (column, row).

**Tech Stack:** React 19, TypeScript 7 (erasableSyntaxOnly), zustand + immer store, SVG, d3-zoom 3.0.0 (new, exact pin), vitest, Playwright.

**Spec:** `docs/design/2026-12-13-atlas-map-maker-design.md` (approved). Read it first; this plan argues from it. Storage layer: `docs/design/2026-12-13-disk-storage-design.md`.

## Global Constraints

- Dependencies are exact versions (`.npmrc` has `save-exact=true`); the only new ones are `d3-zoom@3.0.0` and `@types/d3-zoom@3.0.8`.
- No network requests; the tile art is bundled from `src/assets/tiles/paperhex/`.
- Paperhex is CC BY 4.0: credit "Paperhex by RobbinBanks (https://robbinbanks.itch.io/paperhex), CC BY 4.0" in `ASSETS.md` and Settings, About.
- Files under ~300 lines, one-line doc comments on exports, no TODOs, no em-dashes (—) in any text; UI copy is short, plain, sentence case.
- Every control has a label; the glow is static when `settings.reduceMotion` is true; colours come from theme tokens except the tile art.
- Deleting a tile offers Undo (`undoToast`); clearing a whole map and deleting a map ask first (`confirmAction`).
- One paint stroke is one undo step.
- `npx oxlint --deny-warnings`, `npx prettier --check .`, `npx tsc -b` and all tests pass at every commit.
- Never edit source files while the e2e suite runs (the dev server reloads and causes false failures).

## Review Focus

1. A fast drag skips hexes between pointer events: the stroke must still paint a continuous line (interpolate with `hexLine`). Test in Task 5.
2. A hand-edited map file with ragged rows, tabs, an unknown code or a bad indent: the map still opens, unknown codes are kept, and a clear warning names the line. Never a crash, never silent data loss. Test in Task 3.
3. Painting terrain on a hex that already holds a feature keeps the feature, and the reverse. Test in Task 4.
4. A codex location that is deleted while marked on a map: the marker disappears from the map and its journeys, with no crash on load. Test in Task 4.
5. A large map (5,000 painted hexes) stays smooth: pan and zoom do not re-render every tile. Test in Task 8 (perf budget).

---

### Task 1: Tile art and catalogue

**Files:**

- Create: `scripts/import-tiles.mjs`, `src/features/atlas/tiles/catalogue.ts`, `src/features/atlas/tiles/catalogue.test.ts`, `ASSETS.md`
- Create (generated, committed): `src/assets/tiles/paperhex/*.png`

**Interfaces:**

- Produces:
  - `type TileLayer = 'terrain' | 'feature'`
  - `type TileGroup = 'terrain' | 'water' | 'forests-mountains' | 'buildings'`
  - `interface TileDef { code: string; id: string; name: string; layer: TileLayer; group: TileGroup; src: string }` (`code` is two characters; `id` is the Paperhex file stem, e.g. `snowy-pine-1`)
  - `const TILESET = 'paperhex'`; `const TILES: readonly TileDef[]`; `function tileByCode(code: string): TileDef | undefined`; `function tileById(id: string): TileDef | undefined`
  - Tile geometry measured from the art: `const TILE = { width: number; height: number; hexWidth: number; hexHeight: number; offsetX: number; offsetY: number }` in pixels at 256 px wide.

- [ ] **Step 1:** Write `scripts/import-tiles.mjs <dir-of-zips> `: for each `paperhex-*.zip`, list entries with `unzip -Z1` and read them with `unzip -p` (macOS/Linux), reject any entry that is not `.png`, has `..`, an absolute path or a symlink, verify the PNG signature, then write each tile with `sips -Z 256` into `src/assets/tiles/paperhex/<id>.png`. Maintainer-only script; it prints a summary.
- [ ] **Step 2:** Run it on the four zips the maintainer supplies (`~/Downloads/paperhex-set-*.zip`). Expected: every tile written, nothing rejected.
- [ ] **Step 3:** Write `catalogue.test.ts`: codes are exactly two characters and unique; ids unique; every `src` resolves to an existing file; `layer` is `terrain` for the opaque fill tiles (grassland, sand, sea, dirt, snow, ice, tundra-grass, snowy-hills, snowy-grassy-hills, and the sea set's ocean and coast fills) and `feature` for transparent tiles (forests, mountains, lakes, caves, houses, campfire, ice-spire, frozen-lake); `tileByCode('~~')?.id` is the deep-sea tile.
- [ ] **Step 4:** Run `npx vitest run src/features/atlas/tiles`. Expected: FAIL (module missing).
- [ ] **Step 5:** Implement `catalogue.ts` (static list; import each PNG with Vite's `?url` so it is bundled). Decide layer by inspecting the art: a tile whose hex interior is transparent is a feature. Measure `TILE` from one terrain tile's opaque bounds.
- [ ] **Step 6:** Run the test. Expected: PASS.
- [ ] **Step 7:** Write `ASSETS.md` with the credit line from Global Constraints and the licence link; add the same credit to `src/features/settings/sections/About.tsx`.
- [ ] **Step 8:** Commit: `Add Paperhex tile art and catalogue`.

### Task 2: Hex maths

**Files:**

- Create: `src/features/atlas/hex/hex.ts`, `src/features/atlas/hex/path.ts`, `src/features/atlas/hex/hex.test.ts`

**Interfaces:**

- Produces (all pure):
  - `interface Hex { q: number; r: number }`; `interface Cell { col: number; row: number }`; `type Side = 'e' | 'ne' | 'nw' | 'w' | 'sw' | 'se'`
  - `key(h: Hex): string` ("q,r"); `fromKey(k: string): Hex`
  - `toCell(h: Hex): Cell` / `toHex(c: Cell): Hex` (odd-r offset: odd absolute rows shift right)
  - `neighbor(h: Hex, side: Side): Hex`; `neighbors(h: Hex): Hex[]`
  - `distance(a: Hex, b: Hex): number`; `range(center: Hex, radius: number): Hex[]`; `ring(center: Hex, radius: number): Hex[]`; `hexLine(a: Hex, b: Hex): Hex[]`
  - `hexToPixel(h: Hex, size: number): { x: number; y: number }`; `pixelToHex(p: { x: number; y: number }, size: number): Hex` (pointy-top, cube rounding)
  - `ownedEdge(h: Hex, side: Side): { at: Hex; side: 'e' | 'ne' | 'nw' }` (an edge on `w`, `sw` or `se` belongs to the neighbour)
  - in `path.ts`: `floodFill(start: Hex, inside: (h: Hex) => boolean, limit: number): Hex[]`; `findPath(a: Hex, b: Hex, cost: (h: Hex) => number | null): Hex[] | null` (A*, `null` cost = impassable)

- [ ] **Step 1:** Write tests: the six neighbour offsets `(+1,0) (+1,-1) (0,-1) (-1,0) (-1,+1) (0,+1)` for e, ne, nw, w, sw, se; `distance({q:0,r:0},{q:3,r:-1}) === 3`; `range(origin,1).length === 7`, `range(origin,2).length === 19`; `ring(origin,2).length === 12`; `hexLine` from `(0,0)` to `(4,-2)` has 5 hexes, each adjacent to the next; round trip `toHex(toCell(h))` for 200 hexes including negative rows; `pixelToHex(hexToPixel(h, 40), 40)` equals `h`; `ownedEdge(h,'w')` equals `{ at: neighbor(h,'w'), side: 'e' }`; flood fill stops at `limit`; `findPath` avoids impassable hexes and returns `null` when walled in.
- [ ] **Step 2:** Run `npx vitest run src/features/atlas/hex`. Expected: FAIL.
- [ ] **Step 3:** Implement `hex.ts` and `path.ts` following redblobgames.com/grids/hexagons (axial, cube rounding, lerp line). A* uses `distance` as the heuristic and a binary heap or sorted array.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `Add hex grid maths with pathfinding`.

### Task 3: Map model and file format

**Files:**

- Modify: `src/lib/types.ts` (map types)
- Create: `src/features/atlas/model/tileMap.ts`, `src/lib/storage/format/mapFile.ts`, `src/lib/storage/format/mapFile.test.ts`

**Interfaces:**

- Consumes: Task 1 `TILES`, `tileByCode`, `TILESET`; Task 2 `Hex`, `Cell`, `key`, `toCell`, `toHex`.
- Produces:
  - In `types.ts`: `interface TileCell { terrain?: string; feature?: string }` (tile ids, not codes); `interface MapPlace { at: string; locationId: string }` (`at` = axial key); `interface MapLabel { id: string; at: string; text: string }`; `interface MapEdge { at: string; side: 'e' | 'ne' | 'nw'; river?: boolean; road?: boolean }`; `interface TileJourney { id: string; entityId: string; color: string; stops: string[] }` (location ids, may repeat; written on disk as `character:` per the spec);
    `interface TileMap { kind: 'tiles'; id: string; name: string; tileset: string; cells: Record<string, TileCell>; places: MapPlace[]; labels: MapLabel[]; edges: MapEdge[]; journeys: TileJourney[]; unknown?: Record<string, { terrain?: string; feature?: string }> }`;
    `interface ImageMap extends <today's WorldMap fields> { kind: 'image' }`; `type WorldMap = TileMap | ImageMap`. Existing maps without `kind` load as `'image'` (in `src/lib/migrate.ts`).
  - In `mapFile.ts`: `writeMapFile(m: TileMap): string`; `readMapFile(text: string): { map: TileMap; warnings: string[] }`. Unknown codes are kept in `unknown` (keyed by axial key, holding the raw code) and written back unchanged.
  - In `tileMap.ts`: `bounds(m: TileMap): { min: Cell; max: Cell } | null`; `newTileMap(name: string): TileMap`.

- [ ] **Step 1:** Write `mapFile.test.ts`:
  - round trip of a 6x4 map with terrain and features, two places, a label, a river edge and a journey with a repeated stop: deep-equals;
  - a map painted only at negative columns and rows writes a negative `origin` and odd rows indented by absolute row parity (row -1 indented, row 0 not);
  - an unknown code `zz` survives read then write byte for byte in its grid position, with one warning naming it;
  - ragged rows, tabs and a missing indent load without throwing, and each produces a warning with the 1-based line number;
  - an empty map writes no grid lines and reads back empty;
  - the legend lists only codes used, sorted.
- [ ] **Step 2:** Run `npx vitest run src/lib/storage/format/mapFile.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `mapFile.ts`: front matter fields exactly as in the spec's example (`id, name, tileset, origin, legend, places, journeys, labels, edges`; coordinates written as `[col, row]`), body sections `## Terrain` and `## Features`, cells separated by one space, odd absolute rows prefixed by one space, `..` for empty.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit: `Add tile map model and Markdown map file format`.

### Task 4: Store actions and storage integration

**Files:**

- Create: `src/features/atlas/model/actions.ts`, `src/features/atlas/model/actions.test.ts`
- Modify: `src/lib/storage/format/write.ts` (maps written with `writeMapFile` when `kind === 'tiles'`), `src/lib/storage/format/records.ts` (maps read with `readMapFile` when the file has `tileset:`; warnings go to the existing load-warnings toast), `src/lib/sample.ts` (sample story's map becomes a small painted tile map of Varrow with its places), `src/features/codex/entityLinks.ts` and `src/features/codex/Links.tsx` ("On the map" for tile maps), `src/components/paletteItems.tsx` (map entries)

**Interfaces:**

- Consumes: Task 3 types and `readMapFile`/`writeMapFile`; store `update(fn, tag, opts)`; `undoToast`, `confirmAction`.
- Produces (each a thin wrapper over `useStore.getState().update` with the given history tag):
  - `paintCells(mapId: string, hexes: Hex[], tileId: string, strokeId: string): void` (tag `paint:${strokeId}`, so a stroke coalesces into one undo step; terrain tiles set `terrain`, feature tiles set `feature`)
  - `clearLayer(mapId: string, at: Hex, layer: TileLayer): void` then `undoToast('Removed …')`
  - `swapLayer(mapId: string, at: Hex, tileId: string): void`
  - `markPlace(mapId: string, at: Hex, locationId: string): void` (moves the marker if the location is already on this map)
  - `unmarkPlace(mapId: string, locationId: string): void` (removes journey stops with that location, then `undoToast`)
  - `addJourneyStop(mapId: string, journeyId: string, locationId: string): void`; `addJourney(mapId: string, entityId: string): string`
  - `setLabel(mapId: string, at: Hex, text: string): void`; `toggleEdge(mapId: string, at: Hex, side: Side, kind: 'river' | 'road'): void` (stores via `ownedEdge`)
  - `clearMap(mapId: string): Promise<void>` (asks first)
- [ ] **Step 1:** Write `actions.test.ts` against the store with the sample story: painting terrain on a hex with a feature keeps the feature, and painting a feature keeps the terrain; one stroke of 10 hexes is one undo step; `markPlace` twice for the same location leaves one marker; `unmarkPlace` removes that location's journey stops; deleting a codex location removes its markers and stops (hook into the existing entity delete); a sample-story save/load through `writeMapFile`/`readMapFile` round-trips.
- [ ] **Step 2:** Run `npx vitest run src/features/atlas/model`. Expected: FAIL.
- [ ] **Step 3:** Implement the actions and the storage hooks.
- [ ] **Step 4:** Run the tests and the whole unit suite (`npx vitest run`). Expected: PASS.
- [ ] **Step 5:** Commit: `Store actions and disk storage for tile maps`.

### Task 5: Map canvas

**Files:**

- Create: `src/features/atlas/canvas/MapCanvas.tsx`, `TileLayerView.tsx`, `PlacesLayer.tsx`, `JourneysLayer.tsx`, `LabelsLayer.tsx`, `EdgesLayer.tsx`, `useHexPointer.ts`, `useZoom.ts`; styles in `src/styles/atlas.css`
- Modify: `package.json` (add `d3-zoom@3.0.0`, `@types/d3-zoom@3.0.8`)

**Interfaces:**

- Consumes: Tasks 1–4.
- Produces: `<MapCanvas map={TileMap} brush={string | null} onHexClick={(h: Hex, anchor: DOMRect) => void} />`, imperative `fit()` via `ref`.

- [ ] **Step 1:** Install the two packages with exact versions (`npm i -E d3-zoom@3.0.0 @types/d3-zoom@3.0.8`).
- [ ] **Step 2:** Render: one `<image>` per painted layer, each tile `src` declared once in `<defs>` as a `<symbol>` and placed with `<use>`; tiles grouped into 16x16-hex chunks wrapped in `React.memo` keyed by a chunk version, so pan and zoom only transform the parent `<g>` (Review Focus 5). Empty-hex ring: outlines for every hex within distance 2 of a painted hex (or `range(origin, 3)` when the map is empty).
- [ ] **Step 3:** `useZoom`: d3-zoom on the `<svg>`, scale extent 0.2 to 4, filter so a primary-button drag on a hex paints when a brush is set and pans otherwise; two-finger and wheel always pan or zoom. Zoom level is remembered per map in `localStorage` key `takuri:mapview:<mapId>`.
- [ ] **Step 4:** `useHexPointer`: converts pointer positions with `pixelToHex` (accounting for the zoom transform); during a drag, fills the gap between the last and current hex with `hexLine` (Review Focus 1); one `strokeId` per pointerdown.
- [ ] **Step 5:** Places glow: an SVG ring in the location's colour with a CSS pulse animation, disabled under `[data-reduce-motion='true']`; label on a paper chip. Journeys: dashed paths through place centres. Edges: river and road strokes along the shared hex side.
- [ ] **Step 6:** Unit test `useHexPointer`'s gap filling with a synthetic jump of 5 hexes (expects 6 contiguous hexes). Run, expect PASS.
- [ ] **Step 7:** Commit: `Hex map canvas with pan, zoom and stroke painting`.

### Task 6: Palette and hex menu

**Files:**

- Create: `src/features/atlas/Palette.tsx`, `src/features/atlas/HexMenu.tsx`, `src/features/atlas/PlacePicker.tsx`

**Interfaces:**

- Consumes: `TILES` (Task 1), actions (Task 4), `MapCanvas` (Task 5), `useMenu`/`Modal` from `src/components/ui`.
- Produces: `<Palette brush={string | null} onBrush={(id: string | null) => void} />`, `<HexMenu map={TileMap} at={Hex} anchor={DOMRect} onClose={() => void} />`.

- [ ] **Step 1:** Palette: groups in order Terrain, Water, Forests and mountains, Buildings and landmarks; each button `aria-label` is the tile name and `aria-pressed` when it is the brush; a "No brush (edit)" button; Escape clears the brush. Collapsible on phones.
- [ ] **Step 2:** HexMenu (opens on click when no brush): per layer present, "Swap terrain" / "Swap feature" (compact tile picker filtered to that layer) and "Remove terrain" / "Remove feature"; "Mark as a place" (PlacePicker: existing codex locations plus "New location…") or, if marked, "Open in codex" and "Remove place marker"; "Add label" / "Edit label"; "River on this side…" and "Road on this side…" with a side picker.
- [ ] **Step 3:** Commit: `Tile palette and hex menu`.

### Task 7: Atlas screen

**Files:**

- Modify: `src/features/atlas/Atlas.tsx` (tabs, new map, rename, delete, routes), `src/lib/guides.ts` (atlas guide text)
- Create: `src/features/atlas/LegacyMapView.tsx` (read-only image map with "Start a tile map"), `src/features/atlas/PlacesToPlace.tsx`, `src/features/atlas/JourneysPanel.tsx` (rewrite for tile maps)
- Remove: old image-map editing components that no longer have callers (`MapView.tsx`, `PinEditor.tsx`, `JourneyPaths.tsx`, `mode.ts`), keeping only what `LegacyMapView` needs.

- [ ] **Step 1:** Screen: map tabs; "New map" asks for a name and creates `newTileMap(name)`; map options menu: Rename, Clear map (asks), Delete map (asks; storage moves the file to `.trash`); a "Fit map" button; Palette on the left, canvas centre, Journeys and Places to place on the right.
- [ ] **Step 2:** Legacy maps open in `LegacyMapView` with a note and "Start a tile map", which creates a tile map named "<name> (tiles)" and fills `PlacesToPlace` from the old pins (linked ones by location, unlinked by label).
- [ ] **Step 3:** Update the atlas guide in `src/lib/guides.ts`: pick a tile, click or drag to paint; click a tile with no brush to swap or remove; mark places to make them glow; journeys connect places.
- [ ] **Step 4:** Commit: `Atlas screen for tile maps`.

### Task 8: End-to-end tests and polish

**Files:**

- Create: `e2e/atlas.spec.ts`
- Modify: `e2e/screens.ts` (atlas screen states: palette, hex menu, legacy map), `e2e/perf.spec.ts` (map budget), `README.md` screenshots if present

- [ ] **Step 1:** Write `e2e/atlas.spec.ts`: new map starts empty with the ghost ring; pick Grassland, click a hex: one tile; drag across 6 hexes quickly: 6 contiguous tiles in one undo step (Cmd+Z removes all 6); paint a forest feature on grassland, then grassland again: forest kept; click a tile with no brush, Remove feature: Undo toast restores it; mark a place: glowing ring visible and the codex page shows "On the map"; journey with two stops draws a path; painting beyond the ring grows the map; reload: the map is read back from `maps/<slug>.md` on disk (read the file through `navigator.storage.getDirectory()` and assert the grid text); a hand-edited file with an unknown code shows a warning and keeps the code.
- [ ] **Step 2:** Add the new states to `e2e/screens.ts` so the button crawler, deletes check and accessibility suite cover them.
- [ ] **Step 3:** Perf: extend `e2e/perf.spec.ts` with a 5,000-hex map; budget: zooming and panning frames under 50 ms at 6x CPU slowdown.
- [ ] **Step 4:** Run `npx tsc -b && npx oxlint --deny-warnings && npx prettier --check . && npx vitest run && PW_CHANNEL=chrome npx playwright test --workers=4 --retries=0`. Expected: all pass.
- [ ] **Step 5:** Commit: `End-to-end tests for the map maker`.
