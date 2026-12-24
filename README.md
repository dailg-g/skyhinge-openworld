SKYHINGE — Pull any wind-spire to fold a sky-island upside down; its shadowed belly becomes sunlit ground (6 mesas · 12 hinges · 24 sun-seeds · 48 ring-gates · 192 flip-slabs · 256 terraces)

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/dailg-g/skyhinge-openworld/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/dailg-g/skyhinge-openworld/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A zero-dependency, offline WebGL2 + Canvas 2D open world built for the `best-open-world-game-20261224-0000` competition. Every island has two playable worlds fused across an equatorial brass hinge ring: sunlit terracotta strongholds on the top face, and glowing jade-crystal caverns on the shadowed belly.

## 30-Second Pitch

- **One impossible verb**: Pull any Wind-Hinge (`E`) or press `F` near a mesa to rotate the entire floating island **180°** around its brass hinge ring. Its hanging jade temples, crystal stairs, and sun-seeds swing up into the sky as walkable ground.
- **Living bridges**: 192 mortised **flip-slabs** (6 sky-bridges × 32 slabs) tilt dynamically with their anchor mesas to link rotating horizons.
- **Dual locomotion**: Survey on foot (`WASD`, `Shift`, `Space`) as a brass-hooded cartographer with a terracotta cape, or board the **Origami Thermal Glider** (`V` / `G`) to carve through 48 bronze ring-gates and bank thermal boosts.
- **Goal**: Light all 12 wind-hinges (1 top + 1 belly per mesa) and recover all 24 sun-seeds (2 top + 2 belly per mesa) to reveal the dawn golden sky-atlas across all 6 islands.

## Verifiable Procedural Counts

Run with Node 22 from the repository root:

```sh
node --input-type=module -e "import {worldData} from './game/src/worldData.js'; console.table(worldData(1).counts)"
```

Expected deterministic output for `seed = 1`:

| Key | Count | What It Builds |
| --- | ---: | --- |
| `mesas` | 6 | 6 distinct dual-sided islands: Ochre Citadel, Jade Aqueduct, Cobalt Observatory, Terracotta Mill, Brass Orrery, Quartz Spire |
| `hinges` | 12 | 1 wind-spire hinge on each mesa's sunlit top + 1 on its shadowed belly |
| `seeds` | 24 | 2 sun-seeds on each mesa's top + 2 on its belly |
| `gates` | 48 | 36 paired inter-mesa bronze ring-gates (6 × 6) + 12 high-altitude thermal rings |
| `slabs` | 192 | 6 inter-island flip-slab bridges × 32 articulated stone slabs |
| `terraces` | 256 | Independent low-poly houses, stone arches, wind banners, cloud pines, jade clusters, and obelisks |

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / Arrows | Walk / bank glider relative to camera |
| `Shift` | Sprint on foot / thermal boost in glider |
| `Space` | Jump on foot / climb altitude in glider |
| `C` | Descend altitude in glider |
| `E` | Pull nearest wind-hinge (flip + light) or collect sun-seed |
| `F` | Flip nearest mesa 180° immediately |
| `V` | Board / dismount Origami Thermal Glider |
| `G` | Call glider beside you |
| `Tab` | Toggle enlarged north-up Sky Atlas map |
| `Mouse Drag` / `Wheel` | Orbit camera / zoom distance |
| `Enter` | Keep flying after dawn atlas completion |
| `R` | Reset to next sky seed |

## Screenshots (`shots.json`, 1280×720)

1. **`screenshots/1-cover-hinge.jpg`** (`?shot=hinge&seed=1`) — Cover wonder: Ochre Citadel frozen at `48%` mid-flip, equatorial brass hinge arcs flaring while sunlit towers tilt and glowing jade belly crystals emerge above the clouds.
2. **`screenshots/2-glider-gates.jpg`** (`?shot=glide&seed=1`) — Glider flight: carving through twin bronze ring-gates at `46 KT` with golden ribbons, flanked by the Mill, Spire, and Observatory.
3. **`screenshots/3-belly-ruins.jpg`** (`?shot=belly&seed=1`) — Shadow belly ruins at dusk: mesa flipped `180°` to `BELLY`, traveler grounded beside the crystal shrine, sun-seed, and `[E] PULL HINGE` prompt.
4. **`screenshots/4-sky-atlas.jpg`** (`?shot=atlas&seed=1`) — Dawn overview & completion card: all 6 mesas lit along the golden star-chart loop, clean cloud sea, right-side postcard summary.

## Local Run & Pack

```sh
node serve.ts --port 8080
# Open http://localhost:8080

MAKEFUN_OUTPUT_DIR=../skyhinge-out node main.ts
```

## Source Map (`game/`)

- `game/index.html` — Full-viewport canvas shell, zero external links or storage APIs.
- `game/src/config.js` — Palette tokens, sky moods (`MORNING` / `DUSK` / `DAWN`), counts, physics constants.
- `game/src/random.js` — Deterministic `mulberry32` PRNG and math helpers.
- `game/src/worldData.js` — Pure deterministic generator for `6/12/24/48/192/256` world geometry and anchors.
- `game/src/meshBuilder.js` — Procedural flat-shaded low-poly builder for all 6 unique dual-sided landmarks, traveler, glider, hinges, seeds, gates, slabs, terraces, clouds, and birds.
- `game/src/hingeFold.js` — 180° mesa rotation frames, strict steady-state arc gating, articulated bridge slab transforms.
- `game/src/physics.js` — On-foot surface grounding, glider flight, gate thermal boost, seed/hinge interaction, seed cycling.
- `game/src/audio.js` — Optional Web Audio synthesizer for hinge clunks, wind sweeps, chimes, and dawn chords.
- `game/src/glRenderer.js` — Pure WebGL2 renderer: striped-sun sky shader, 3-band cel-shading + emissive + fog, smooth-normal ink outline pass, contact shadows, FX ribbons, and atlas routes.
- `game/src/mapRenderer.js` — North-up `WORLD MAP` radar and enlarged `TAB` map with spacious 2-row legend.
- `game/src/hudRenderer.js` — Canvas 2D poster HUD, flip inclinometer, airspeed gauge, context prompt, and completion postcard.
- `game/src/input.js` — Keyboard and drag-orbit camera input controller.
- `game/src/shots.js` — Frozen postcard presets for `shots.json`.
- `game/src/main.js` — Game loop, state orchestration, and read-only telemetry hook `window.__SKYHINGE_DEBUG__.getTelemetry()`.

MIT License — see [LICENSE](./LICENSE).
