# Atlas: a hex tile map maker

Status: ready for the maintainer's approval, 13 Dec 2026.

## Intent

The Atlas helps a writer think about geography while writing: where places
are, how far apart, what lies between them, and who travelled where. It is a
working sketch for the writer, not art for readers. Today the Atlas only shows
an uploaded image with pins, and its pan, zoom, pins, journeys and upload were
all reported broken. It is replaced by a map maker that needs no drawing
skill: the writer places hexagonal tiles.

## Goals

- Anyone can make a pleasant, readable map in minutes by clicking tiles.
- Every change is easy to make and to undo: place, swap, delete.
- Places on the map are linked to codex locations; journeys connect them.
- Maps are small, readable text files on disk that an AI agent can edit.
- Fast on a weak laptop, with mouse, trackpad and touch.

## Non-goals

- Print-quality or reader-facing art, free drawing, painting, procedural world
  generation, or realistic terrain.
- Uploading map images (removed; see Migration).
- Zoomed-in city and village maps in this version (the format allows them).

## Anti-goals (failure even if it works)

- A tool that needs artistic skill or many steps to place one thing.
- Tiles that look like flat placeholder icons.
- A map that is lost, corrupted or unreadable outside Takuri.

## Approaches considered

1. **Freehand SVG map sketcher** (paint land, stamp symbols, draw rivers):
   flexible, but needs drawing skill and much custom tooling. Not chosen.
2. **Reuse the Board engine (React Flow)**: good for pins, wrong for terrain.
   Not chosen.
3. **Embed Excalidraw**: heavy, hard to theme, linking places is custom work.
   Not chosen.
4. **Hexagonal tiles from an open art set** (chosen by the maintainer): no
   drawing skill, every change is a click, beautiful art from an artist.

### Tile art (chosen)

[Paperhex](https://robbinbanks.itch.io/paperhex) by RobbinBanks, licensed
CC BY 4.0: minimalist watercolour on textured paper, pointy-top hexes, 527 x 525
PNGs. Terrain tiles fill the hex; feature tiles (mountains, houses, campfires,
spires) are transparent overlays placed on terrain. Four sets: base (grassland,
sand, sea, dirt, pine forests x4, mountains x9, lakes x3, grassy hills x4,
caves), sea and coast, desert, and snow and tundra (with buildings).
Attribution goes in Settings, About and in `ASSETS.md`. Assets are bundled with
the app, never fetched.

Rejected: Kenney hexagon packs (CC0, but bright game style), Screaming Brain
hex tiles (CC0, but realistic textures), Isle of Lore (paid licence forbids
redistribution).

## How it works (decided with the maintainer)

- **Empty start.** A new map is a small patch of faint empty hex outlines on
  paper, centred on screen.
- **Palette.** A panel at the side holds tile buttons grouped by kind (terrain,
  water, forests and mountains, buildings and landmarks), each showing its real
  tile. Picking one selects it as the brush.
- **Paint.** With a tile selected, clicking a hex places it; clicking and
  dragging paints every hex the pointer crosses. Terrain replaces terrain;
  a feature tile goes on the feature layer of the hex.
- **Edit.** With no tile selected (Escape or clicking the selected tile again
  clears the brush), clicking a filled hex opens a small menu on it:
  Swap (pick a different tile from a compact picker), Delete (empties it),
  and the place actions below. When a hex has both terrain and a feature, the
  menu offers each layer separately. Deleting a tile offers Undo (no dialog);
  clearing a whole map asks first.
- **Grows as you paint.** There are no edges: a ring of empty hexes always
  surrounds the painted area, and painting into it extends the map.
- **Location markers.** "Mark as a place" links a hex to a codex location (or
  creates one). The hex gets a soft glowing ring in the location's colour,
  gently pulsing (static when Reduce motion is on), and a small paper label
  with the name. "Open in codex" from the marker; the location's codex page
  shows "On the map", which jumps to that hex.
- **Journeys.** Pick a character, then click marked places in order; the route
  is drawn as a dashed line from glow to glow. Several journeys per map.
- **Labels.** Free text labels can be placed on any hex (regions, seas).
- **Navigation.** Pan by dragging empty space or with two fingers; zoom with
  the wheel, pinch, or the + and - buttons; "Fit map" frames what is painted.
- **Undo and redo** use the app's existing history.

## Data structure

Hexes use **axial coordinates** `(q, r)` (cube coordinates with `s = -q - r`
implied), the standard model for hex grids
([Red Blob Games](https://www.redblobgames.com/grids/hexagons/)).

- **Neighbours are computed, never stored.** The six neighbours of `(q, r)`
  are fixed offsets: `(+1,0) (+1,-1) (0,-1) (-1,0) (-1,+1) (0,+1)`. Storing them
  would duplicate data that could disagree after a hand edit.
- **The map is a sparse table** `"q,r" -> { terrain?, feature?, place? }`.
  Only painted hexes exist, so the map grows without resizing. Large maps are
  grouped into 16 x 16 chunks so only visible chunks render.
- **Edges hold what lies between hexes** (rivers, roads, later walls and
  borders). Each hex owns three edges (`e`, `ne`, `nw`); the other three belong
  to its neighbours, so every edge is stored exactly once.
- **Built-in algorithms**, all unit tested: neighbours, distance
  (`(|dq| + |dr| + |ds|) / 2`), range and ring (brush sizes, areas), line
  between hexes, flood fill (fill a sea or forest), and A* pathfinding for
  travel routes, which journeys may use to show distance and travel time once a
  map scale is set.

Each map is one Markdown file, `maps/<slug>.md`. Tile images are not stored in
the story; the file only records which tile sits where.

```markdown
---
id: map_varrow
name: Varrow
tileset: paperhex
origin: [-3, -2] # column and row of the top-left hex in the grids
legend: # two-letter codes used in the grids
  ~~: sea
  gr: grassland
  sn: snow
  fo: pine-forest-1
  mo: mountain-3
  hu: tundra-house
places:
  - at: [4, 2] # column, row, as in the grids
    location: loc_emberfall
edges: # what lies between hexes; each hex owns e, ne, nw
  - at: [3, 1]
    side: ne
    river: true
  - at: [3, 1]
    side: e
    road: true
journeys:
  - character: cha_sefa
    color: '#D9616B'
    stops: [loc_emberfall, loc_saltmere]
labels:
  - at: [2, 0]
    text: Isle of Gloam
---

## Terrain

~~ ~~ gr gr gr ~~
~~ gr gr gr sn ~~

## Features

.. .. .. .. .. ..
.. .. fo fo mo ..
```

- Rows are lines of two-letter codes; odd rows are indented one space, as hex
  rows sit ("odd-r" offset layout). `..` is an empty hex. The grids are a
  readable view of the same sparse table. Everything in the file (`origin`,
  `places`, `labels`, `edges`) uses column and row, exactly as a reader counts
  them in the grids; the app converts to axial `(q, r)` on load and back on
  save, which is exact both ways. The parser reports a malformed grid instead
  of loading it silently.
- The grids cover only the painted area. Growing north or west lowers
  `origin`; coordinates of places and labels never change. A grid is at most
  2000 columns and rows from its top-left hex. Cells beyond that are never
  dropped: they are written as an `overflow` list in the front matter,
  `- {at: [col, row], terrain: sn, feature: cf}`, using the same codes.
- Unknown codes or tiles (from a newer tile set) render as a neutral
  placeholder and are preserved untouched.
- Each map names its tile set, so tile sets can grow without breaking maps.
- Future zoomed-in maps are separate files beside their parent
  (`maps/varrow/emberfall.md`) with `parent: map_varrow` and `at: [4, 2]`, and
  may use another tile set; the parent hex then shows a zoom badge.

## Constraints

- Rendered as SVG with each tile image defined once and reused; must stay
  smooth at a few thousand tiles on a weak laptop (6x CPU slowdown budget as
  in the perf test).
- Pan and zoom via d3-zoom (ISC). Hex maths (axial and offset coordinates,
  pixel to hex, neighbours) written in-house with unit tests.
- Works in all eight themes: the paper background and labels follow the
  theme; tile art stays as painted.
- Accessible: the palette and the hex menu are keyboard reachable; tiles have
  names; the glow respects Reduce motion.
- No network requests; the art ships in the app bundle (also in the
  single-file build, which grows by the art's size).

## Migration

Existing maps (an uploaded image with pins and journeys) are kept read-only:
they open in a simple viewer with a note offering "Start a tile map", which
creates a new tile map with the same places listed for the writer to place.
Nothing is deleted.

## Decisions from the builder check

These were settled by the author after a builder's review; marked so the
maintainer can check them.

- **Which layer a tile belongs to** follows the art: tiles that fill the hex
  (grassland, sand, sea, dirt, snow, ice, tundra, hills) are terrain; tiles
  drawn on a transparent hex (forests, mountains, lakes, caves, houses,
  campfires, spires, landmarks) are features. Painting terrain replaces
  terrain; painting a feature replaces the feature and keeps the terrain.
  A feature may sit on an empty hex (it shows on bare paper). One legend is
  shared by both grids. _(author's call)_
- **Art pipeline:** the maintainer supplies the Paperhex zips; they are checked
  (only PNG, no unsafe paths) and kept outside the repo. A script downscales
  each tile to 256 px wide (and 128 px for the palette) into
  `src/assets/tiles/paperhex/`, which is committed with `ASSETS.md`. Hex
  geometry is measured from the art (pointy-top, padding included), not
  assumed. _(author's call)_
- **Data model:** `WorldMap` becomes a tagged union: `{ kind: 'tiles', … }` for
  tile maps and `{ kind: 'image', … }` for legacy maps (read-only). In the
  store, a tile map keeps its grids as a sparse record keyed by `"col,row"`
  for terrain and features, so an edit touches one key and undo stays cheap.
  A paint stroke is one undo step (one history tag per stroke). _(author's call)_
- **Places:** a codex location can be marked on at most one hex per map (it
  may appear on several maps, for example a world map and later a zoomed-in
  one). Marking it again moves the marker. Unmarking a place that a journey
  uses removes those stops and offers Undo. Deleting or swapping a tile keeps
  its marker (the place is about the hex, not the art). Journey stops may
  repeat, for round trips. _(author's call)_
- **Several maps:** the Atlas keeps its row of map tabs, "New map" (asks for a
  name; one tile set for now, so no choice is shown), and map options for
  rename and delete (delete asks first and moves the file to the trash, per the
  storage design). Renaming renames the file; links use ids, so nothing
  breaks. _(author's call)_
- **Legacy maps:** "Start a tile map" creates a new tile map beside the old
  one. Pins linked to codex locations appear in a "places to put on the map"
  list; unlinked pins appear there by label only. Nothing is written to the
  codex and the old map is not changed. Legacy journeys stay on the legacy
  map. _(author's call)_
- **Row indentation** follows the absolute row number: a row is indented when
  its row number (origin row plus line index) is odd. Growing north lowers
  `origin` and keeps every existing line's indentation correct; files edited
  by hand or by an AI stay valid. _(author's call)_

## Left to the builder

- Exact palette grouping and order, menu layout, glow styling, label styling.
- Tile codes for each Paperhex tile (two characters, readable).
- Drag-painting details (no duplicate history steps per drag: one undo step
  per stroke).
- Test plan: unit tests for hex maths and the text format round trip
  (including unknown codes and origin shifts); e2e for paint, drag, swap,
  delete with Undo, grow, mark place, journey, reload from disk, and the
  crawler and accessibility suites on the new screen.
