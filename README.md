SKYHINGE — Flip any floating island 180° around its brass hinge ring; shadowed obsidian-jade underworld becomes sunlit ground, twisting 20 sky-bridges live (18 mesas · 36 hinges · 72 sun-seeds · 128 gates · 640 flip-slabs · 1,440 ruins)

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/dailg-g/skyhinge-openworld/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/dailg-g/skyhinge-openworld/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A zero-dependency, offline WebGL2 + Canvas 2D open world built for the `best-open-world-game-20261224-0000` competition. Across a three-ring, multi-altitude archipelago spanning elevations `-16m` to `+46m`, all 18 floating mesas carry two playable worlds fused across an equatorial brass gear ring: sunlit terracotta citadels above, and sapphire-obsidian jade sanctuaries below.

## 30-Second Pitch

- **One impossible verb**: Pull any Wind-Hinge (`E`) or press `F` near any mesa to rotate the entire floating island **180°** around its equatorial brass trunnions. Hanging crystal obelisks, jade colonnades, and sun-seeds swing upright as walkable sunlit ground.
- **20 living sky-bridges**: 640 articulated **flip-slabs** (6 inner ring + 6 radial + 6 outer links + 2 cross-canyon spans × 32 slabs) tilt and arch live to track rotating mesa edges.
- **Dual locomotion**: Survey on foot (`WASD`, `Shift`, `Space`) as a red-cloaked cartographer, or board the **Origami Thermal Glider** (`V` / `G`) to carve at `86 KT` through 128 winged bronze & thermal gates.
- **Scale & goal**: Light all 36 wind-hinges (1 top + 1 belly per mesa) and collect all 72 sun-seeds (2 top + 2 belly per mesa) across all 18 islands to illuminate the full dawn archipelago dossier.

## Verifiable Procedural Counts

Run with Node 22 from the repository root:

```sh
node --input-type=module -e "import {worldData} from './game/src/worldData.js'; console.table(worldData(1).counts)"
```

Expected deterministic output for every `seed >= 1`:

| Key | Count | What It Builds |
| --- | ---: | --- |
| `mesas` | 18 | 3-ring multi-altitude archipelago: 6 Tier-1 capitals (`r 21.8–24.6`), 6 Tier-2 cliff bastions (`r 15.6–17.0`), 6 Tier-3 watchtower islets (`r 12.5–13.4`) |
| `hinges` | 36 | 1 interactive wind-spire hinge on each mesa's top face + 1 on its shadowed belly |
| `seeds` | 72 | 2 collectible sun-seeds on each mesa's top face + 2 on its belly |
| `gates` | 128 | 100 paired bridge-route bronze wing-gates (20 × 5) + 28 multi-altitude thermal rings |
| `slabs` | 640 | 20 articulated flip-slab sky-bridges × 32 tilted stone slabs |
| `ruins` | 1,440 | 80 static low-poly ruins baked into each mesa hull (44 top + 36 belly per island, 18 total hull draw calls) |

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / Arrows | Walk / steer glider relative to camera |
| `Shift` | Sprint on foot / thermal boost in glider |
| `Space` | Jump on foot / climb altitude in glider |
| `C` | Descend altitude in glider |
| `E` | Pull nearest wind-hinge (flip + light) or collect sun-seed |
| `F` | Flip nearest mesa 180° immediately |
| `V` | Board / dismount Origami Thermal Glider |
| `G` | Call glider beside you |
| `Tab` | Toggle enlarged 18-mesa north-up Sky Atlas radar |
| `Mouse Drag` / `Wheel` | Orbit camera / zoom distance |
| `Enter` | Keep flying after dossier completion |
| `R` | Reset to next sky seed |

## Screenshots (`shots.json`, 1280×720)

1. **`screenshots/1-cover-hinge.jpg`** (`?shot=hinge&seed=1`) — Ochre Citadel suspended at `74°` mid-flip over open cloud sea with warm terracotta fortress vs. sapphire-jade underworld, red-cloaked traveler grounded in foreground, and floating 66px masthead.
2. **`screenshots/2-glider-gates.jpg`** (`?shot=glide&seed=1`) — Banked `86 KT` flight through aligned thermal gates along an open high-sky corridor while Jade Aqueduct flips live (`72°`) in the right mid-distance.
3. **`screenshots/3-belly-ruins.jpg`** (`?shot=belly&seed=1`) — Quartz Spire flipped `180°` at dusk: traveler stands in an open plaza facing the sapphire-obsidian & emerald colonnade sanctuary with Ochre Citadel mid-flip (`79°`) beyond.
4. **`screenshots/4-sky-atlas.jpg`** (`?shot=atlas&seed=1`) — Soft dawn panorama framing all 18 mesas and 20 golden constellation spans beside the right-hand `18-MESA ARCHIPELAGO DOSSIER` card and `TOP ⇄ 180° ⇄ BELLY` cross-section diagram.

## Local Run & Pack

```sh
node serve.ts --port 8080
# Open http://localhost:8080

MAKEFUN_OUTPUT_DIR=../skyhinge-out node main.ts
```

## Source Map (`game/`, 30-Second Outline)

- `game/index.html` — Full-viewport canvas shell, zero external links or storage APIs.
- `game/src/config.js` — Palette tokens, 4 sky moods (`MORNING` / `CANYON` / `DUSK` / `DAWN`), 18 mesa tiers, 20 bridge pairs, physics constants.
- `game/src/random.js` — Deterministic `mulberry32` PRNG and vector helpers.
- `game/src/worldData.js` — Deterministic generator guaranteeing exact `18/36/72/128/640/1440` counts for every seed.
- `game/src/meshBuilder.js` — Rugged 14-gon dual-sided mesa hulls with baked ruins, non-conical jade sanctuaries, winged low-poly gates, and selective outline smoothing.
- `game/src/hingeFold.js` — 180° Rodrigues rotation frames, flip arc gating, and dynamic bridge slab solver.
- `game/src/physics.js` — Dynamic grounding across 18 mesas and 20 bridges, glider flight, gate boosts, seed/hinge collection.
- `game/src/audio.js` — Offline Web Audio synthesizer for hinge clunks, chimes, gate sweeps, and victory chords.
- `game/src/glRenderer.js` — WebGL2 renderer: clean soft-halo sky shader, 3-band cel shading (`>=0.56`) + masonry grain + Fresnel rim, selective ink outlines, 3-layer clouds, dual-tone flip arcs & ribbons.
- `game/src/mapRenderer.js` — 18-mesa 3-ring radar & enlarged `TAB` map with 2-row legend.
- `game/src/hudRenderer.js` — Obsidian-brass HUD, floating cover masthead, proportional progress bars, dual-hemisphere flip compass, and dossier cross-section card.
- `game/src/input.js` — Keyboard and drag-orbit camera input controller.
- `game/src/shots.js` — Four mathematically cleared 1280×720 shot presets.
- `game/src/main.js` — Game loop, seed lifecycle, and read-only `window.__SKYHINGE_DEBUG__.getTelemetry()`.

MIT License — see [LICENSE](./LICENSE).
