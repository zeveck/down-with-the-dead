# Room templates

One JSON file per template; `index.json` lists the ids the game and
`tools/gen-check.mjs` load. `game/src/towergen.js` reads them (see the comment
on `layoutRoom`). This file is the reference for the format, and lists the
fields that milestone 3 still has to give behaviour to.

## The format today (read by towergen.js / graph.js)

| Field | Meaning |
|---|---|
| `id` | Same as the file name. |
| `kind` | Room kind (office, break, storage, conference, hallway, restroom, server, security, records, lab, suite, shop, lobby, trap, ...). render.js draws lobby windows for `lobby`; the rest is a label for now. |
| `zones` | Zone numbers 1-5 whose floors may use it. |
| `weight` | Draw weight in its zone pools (default 1; `0` also counts as 1, so use a small number like 0.6 for rare rooms). |
| `w` | `[min, max]` width, multiples of 16, inside 96-240. |
| `vent` | Room has the 16 px duct along its ceiling. Neighbouring vent rooms share one duct. |
| `glass` | Glass walls / city windows (zones 1-2 look). |
| `props` | `{ t, a, x, w, h, decor?, solid? }`. `a`: `l` = left edge from the room's left wall, `r` = right edge from the room's right wall, `c` = centre offset from the room's centre (the same anchors for every item below). A prop is a one-way platform you can stand on unless `decor` (drawn only) or `solid` (blocks; then the room needs `split`/`edges`). |
| `grates` | Ceiling grates (`{a, x}`); only in `vent` rooms. Every grate must sit over a non-decor prop at least 18 px tall at every width (gen-check checks this). |
| `spawns` | Zombie spots (`{a, x}`); the zone density picks how many are used. |
| `loot` | `{a, x, k}` with `k` `crate` (supplies, 45% chance) or `snack` (70%). |
| `drums` | Fuel-drum spots; 2-4 per floor are drawn from all rooms. |
| `split`, `regions`, `edges` | A room in two regions (left/right of `split`) and the edges it claims: `[from, to, "std,u9", "one"|"two"]`. One-way rooms are flipped to face the stairs down. |
| `pins` | Fixed features (the landing's elevator and fuse box). |
| `special` | Not in the ordinary pool; placed by code only (landing, set pieces, the pinned rooms below). |
| `setPiece` | On a `special` template named `set-<name>`: `fillFloor` already pins it on that set piece's floor (party, siege, breach, atrium). |
| `noFeatures` | No stairs doorway or shaft door may fall inside this room. |
| `safe` | No zombies, drums or loot are placed (landing). |
| `noFlip`, `theme` | As before. |

## New fields (written into the templates, not yet read by code)

Milestone 3 implements these. Every one is data only today: the current
generator ignores them, so every template already passes the graph check as
it is. "Point" means an anchored position `{a, x}` like a spawn.

### Art
- **`props[].art`**: the `items` key in `game/assets/env-manifest.json` to draw
  the prop with (`zone2/office-desk`, `common/shelves`, ...). Prop `w`/`h` were
  chosen near the art's size. The older 19 templates have no `art`; a mapping
  for their `t` names: desk `zone2/office-desk` (zone 1 `zone1/executive-desk`,
  zone 5 `zone5/lobby-desk`), cabinet `zone2/filing-cabinet`, shelf
  `common/shelves`, crates/crate `common/box-stack` (cardboard
  boxes, never the loot crate's art), table `zone2/conference-table`
  (breakroom: `zone1/snack-table`), cooler `zone2/water-cooler`, stalls
  `common/restroom-stalls`, bookshelf `zone1/bookshelf`, sofa
  `zone1/party-sofa` (zone 5 `zone5/lobby-sofa`), piano `zone1/grand-piano`,
  bar `zone1/ballroom-bar`, palm `zone1/potted-palm`, planter `zone5/planter`,
  cubicle `zone2/cubicle-wall`, copier `zone2/copy-machine`, rack
  `zone2/server-rack` (zone 3 `zone3/server-rack-lab`), tank `zone3/lab-tank`,
  bench in labs `zone3/lab-bench`, luggage `zone4/luggage-cart`, clothes
  `zone4/clothes-rack`, mannequin `zone4/mannequin`, counter
  `zone4/shop-counter`, bed `zone4/hotel-bed`, monitors `common/monitor-bank`.
  No art yet: hallway bench, plant, screen, statue, sink, pipes, cart, dresser,
  chandelier (keep the code shapes).
  Never give a prop a pickup's or a container's art (`common/crate`, medkit,
  snack, keycard, vault key, fuel drum, weapons, a closed `common/gun-locker`)
  unless it marks the real thing's own spot (a `gunLocker`'s footprint prop):
  background clutter must not look like something you can take or open. The
  armory lab's flanking lockers are `common/gun-locker-open` (emptied).
- **`props[].y`**: for a wall-mounted decor prop (elevator sign), the top of the
  prop in room y (0 = ceiling) instead of standing on the floor.
- **`props[].spansAbove`**: the prop is taller than the room (the 100 px
  escalator in `atrium-lower`) and is drawn up into the floor above.

### Placement
- **`rare`**: the zone's rare room (wine cellar, mailroom, armory lab, hotel
  suite, Security HQ). Weights are tuned so one lands on about 1 floor in 6
  (measured 16.5-17.1% over 500 Skyscraper towers). Optional for m3: allow at
  most one rare room per floor; the map/blackbox can use the flag.
- **`pinFor`**: placement specials (`fd.specials`, from `placeSpecials`) that
  need this template on their floor. m3 pins it in `fillFloor` like a set
  piece (try placements in seeded order, then fill the gaps):
  - `trap-room`: `rescue` and `nick` floors (special: only placed by pinning).
  - `robot-lab`: the `robotLab` floor (special).
  - `vampire-vault`: the `vault` floor (special).
  - `records-room`: the `vaultKey` floor in zone 4 (also in the ordinary pool;
    on that floor its `keySpot` holds the vault key).
  - `lab-office`: the `keycard` floor (ordinary pool too; its `keySpot` holds
    the keycard). The keycard floor can be the robot lab floor itself.
  - `atrium-upper`/`atrium-lower`: `atriumPair`, a pair of consecutive zone-4
    floors chosen on the spine (not placed yet; see Atrium).
- **`floorEnd`**: `"require"` = the room must be the first or last room of the
  floor (x0 = 0 or x1 = 1440), so its only door is the one to its neighbour;
  `"prefer"` = try the ends first, else anywhere. With `noFeatures`, the ends
  are refused when a stairs column falls there; then try the other end.
- **`door`**: the kind the door(s) into this room get in `assemble()`:
  `"lockdown"` (trap room) or `"vault"` (vault). graph.js must treat
  `lockdown` as passable (wall switch outside / Use from inside: no item) and
  `vault` like `locked` (never counts) until opened. A `vault` room must have
  `floorEnd: "require"` so nothing but treasure is behind it.
- **`noSpawns`**: no ordinary zombies are placed (makeRoom only sets
  `noSpawns` from `safe` today; read this field too).
- **`zones` on an item** (inside `uvLamps`): the item exists only on floors in
  those zones (security office's UV lamp only in zones 3-5).

### Loot, keys, items
- **`loot[].always`**: placed every time (skip the 45%/70% roll).
- **`loot[].heal`**: snack heal in half-hearts, the unit populate already
  writes (`heal: 2` = "snacks heal 1"). The wine cellar's snacks are `heal: 4`
  ("snacks heal 2").
- **`loot[].k: "medkit"`**: a medkit (hotel suite, vault). Not handled by
  populate yet.
- **`keySpot`**: `{a, x, k}` with `k` `keycard` or `vaultKey`: where the key
  lies when this room is on the `keycard`/`vaultKey` floor. On other floors it
  is unused.
- **`heavy`**: `{a, x, pool, always}`: a found heavy weapon pickup (armory lab,
  on the workbench).
- **`gunLocker`**: `{a, x, pool, chance}`: a gun locker (Use opens it; holds a
  heavy weapon from `pool` with `chance`, else supplies). Art
  `common/gun-locker` / `common/gun-locker-open`.
- **`survivor`**: `{a, x}`: a trapped survivor stands here (hotel suite; the
  trap room uses `trap.survivor`). Whether the hotel suite's survivor counts
  as one of the tower's rescues is m3's call (the design lists it as the
  zone-4 rare room's prize).

### Security
- **`lasers`**: `[{a, x, beam}]` laser tripwires, emitters on both walls at
  `x`, beam across the floor width of one column: `beam: "low"` (y = 82, jump
  it) or `"high"` (y = 68: hits a standing hero, 64-90, not a crouched one,
  74-90). Breaking one: alarm, wakes the floor, closes its lockdown doors for
  20 s. Art `common/laser-emitter`. Never blocking in the graph.
- **`lockdowns`**: `[{a, x, switches: [point...], art}]`: a lockdown door
  inside the room at `x` (it is also the room's `split`; the template claims
  the two-way edge). Open normally; shuts for 20 s on an alarm; opened by
  either wall switch or by Use from the side you're on. Graph: passable.
- **`turrets`**: `[{a, x, y, box: point, art}]`: a wall turret at (x, y) and
  its control box at floor level. Same shape floor.js already reads from hand
  floors (`{x, y, box}`, room-relative): layoutRoom/populate need to emit
  `fd.turrets` from templates.
- **`uvLamps`**: `[{a, x, cone, switches: [point, point], zones?}]`: a UV lamp
  in the ceiling at `x`, cone `cone` px wide (40) on the floor below; a switch
  on each wall, outside the cone (validated). Art `common/uv-lamp` /
  `common/uv-lamp-broken`.
- **`cameras`**: `{a, x, floors}`: Use at the monitors to light up the next
  `floors` floors' layouts and contents on the map (security office 3;
  Security HQ 10).
- **`blueprints`**: `{a, x}`: Use at the blueprint table: reveal the zone's
  vents, hidden rooms and locked rooms' contents (records room).

### Rooms with a mechanic
- **`trap`** (trap-room): `{survivor: point, switchOutside, art, switchArt}`.
  The room's door is a lockdown door (`door: "lockdown"`) holding the survivor.
  The wall switch goes on the neighbouring room's wall, `switchOutside` px from
  the doorway, on the side you reach it from (the arrival side; for a
  `floorEnd` room there is only one side). From inside, Use opens it.
- **`chargingBay`** (robot-lab): `{a, x, needs: "keycard", hero: "unit9", art,
  artOn}`: Use with the keycard powers the bay and UNIT-9 joins.
- **`vault`** / **`coffin`** (vampire-vault): the vault door is the room's
  door (`door: "vault"`, needs `vaultKey`; opens from inside); the coffin at
  `coffin` wakes Vesper.
- **`glassShards`**: `[{a, x, w}]`: broken glass patches (w <= 24), zones 1-2;
  hurt only Nick. Art `common/broken-glass`.
- **`spawns[].k`**: a preferred zombie kind for that spot (`crawler` in
  restroom-crawlers); use it when the zone's kind table has that kind,
  otherwise roll as usual.

### Set pieces (pinned already; their mechanics are m3)
- **`siege`** (set-siege, the copy room): `{seal: "both", waves, perWave,
  liftAt, waveFrom: [point...]}`: on entry both doors seal (they don't open
  from inside), waves of `perWave` at the `waves` times (s) from the
  `waveFrom` spots, lifted at `liftAt` s or when every wave is dead. `spawns`
  is empty so populate puts nobody in it. Graph: passable (it always lifts).
- **`tanks`** (set-breach): `[point...]`: each lab tank bursts a bloater as you
  pass (art `zone3/lab-tank` / `zone3/lab-tank-burst`; ids `<room>-k<i>` for
  `burst` in the save). Its two turrets are in `turrets`.
- **`horde`** (set-atrium): `{count, spawnAt: [point...]}`: the concourse
  horde.
- **`atrium`**: `{part, pair?, balcony?: {a, x, w}, landing?: {a, x, w},
  escalator?: {a, x, end}}`.
  - `set-atrium` (`part: "concourse"`) is the one-floor fallback from the cut
    list: a wide concourse with a balcony rail you can stand on and an
    escalator end; it plays as an ordinary room today.
  - `atrium-upper` / `atrium-lower` are the two-floor version: the spine
    picks two consecutive zone-4 floors (`atriumPair`) and pins upper on the
    first and lower straight below it at the same x (both 240 wide). Dropping
    off the `balcony` lands on the `landing` span of the floor below (a new
    entry place for the lower floor's graph, like a shaft bottom); the
    escalator (`end: "top"`/`"bottom"`) joins them both ways. Both are
    `noFeatures`; breach charges are refused over them.

## Milestone 3: done (where each field lives)

All the fields above are read now. `towergen.layoutRoom` maps every item to
floor x (`room.x.*`), `populate` turns them into `fd.lasers`, `fd.lockdowns`,
`fd.turrets`, `fd.uvLamps`, `fd.cameras`, `fd.blueprints`, `fd.glass`,
`fd.lockers`, `fd.items` (keys, heavy weapons), `fd.survivors`, `fd.traps`
(outside switches), `fd.bays`, `fd.coffins`, `fd.tanks`, `fd.siege`, and the
atrium features (`balcony`, `escTop`, `escBottom` with `to` = the other end's x,
`atrLanding`). floor.js gives them behaviour.

- Pinning: `placeSpecials` runs on a skeleton before any spine, so the
  `pinFor` rooms are pinned in `fillFloor` with `floorEnd` (ends first) and
  `noFeatures`; a floor whose trap switch, key, bay or atrium end isn't
  reachable for both movement kinds is re-rolled (`secretsReachable`).
- Doors: `door: "lockdown"` makes the trap room's doors `lockdown` (passable
  in the graph: a switch outside each door, Use inside); `door: "vault"` makes
  the vault door `vault` (never counts, like `locked`).
- The Mall Atrium set piece is the two-floor pair (upper on the zone's first
  floor, lower with the concourse horde below it); `set-atrium` is the
  fallback when no x fits both floors (gen-check counts `atriumFallbacks`).
  Tall and Skyscraper towers get one more quiet pair in zone 4.
- Escalator: `{a, x, end, other}`: `other` is the far end in the other room
  (the foot is at r 104 below, the top at r 34 above). The remade escalator
  art (114x88) fits the room, so `atrium-lower` no longer needs `spansAbove`
  (drawPropArt still lets a prop taller than the room draw up into the slab).
- Glass: template `glassShards` in zones 1-2, plus a 30% patch in glass-walled
  zone 1-2 rooms.
- Crawlers in vents: zone 4-5 vent runs (35%) get one crawler in the duct.

## Checking

- `node tools/gen-check.mjs 2000` must PASS with no more re-rolls than before.
- `node tools/save-roundtrip.mjs` must PASS (every floor delta field survives save, restore, save).
- Pinned (`special` + `pinFor`) templates aren't in the ordinary pool, so the
  normal run never uses them; they were checked by dropping each into its zone
  pool at a high weight over 150 Skyscraper towers (every floor passed
  checkFloor, 0 re-rolls). Re-run that whenever you change one.

## Hidden rooms (milestone 5)

- **`hidden: true`** with `special: true`, `floorEnd: "require"`, `noFeatures`,
  `noSpawns` and **`door: "cracked"`**: a stash at a floor end behind a cracked
  wall (`hidden-stash`, `hidden-armory`, `hidden-vent-stash`). `fillFloor` adds
  one on about 13% of ordinary floors (its own seeded stream; dropped if the
  floor won't fill with it, and never with two special-door rooms side by side).
- The cracked wall is a door of kind `cracked`: the graph never counts it (like
  a vault), a kick, an elbow drop or any blast breaks it for good (saved as
  `kicked`), and Use ignores it. A `vent` hidden room shares the duct with a
  vent neighbour, so it can also be reached from above (its grate sits over a
  crate, so it's two-way).
- Until it's known the room is drawn as the building's edge and left off the
  map; Mk IV sensors, the records room's blueprints or a full Overload scan put
  it on the map (dashed gold outline and a "?"). Mk II/III and the security
  cameras don't.
- gen-check proves: at a floor end, no features inside, a cracked wall present,
  unreachable with the wall standing (unless by vent), the floor passing with
  it broken.

