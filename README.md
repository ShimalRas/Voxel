# Voxel Engine

Voxel is evolving into a modular, real-time world simulation engine. Voxel Studio is the development environment, Voxel: Fantasy is its flagship demonstrator, and Terrain Sandbox/headless execution validate reuse. See the [project vision](docs/PROJECT_VISION.md).

**v0.3.1 is in progress; package version remains v0.3.0.** Fantasy, Terrain and headless hosts now use one EngineRuntime. Fantasy uses validated application services and modular v3 persistence. The root SDK excludes graphical/Fantasy value imports; graphical helpers and the compatibility viewport have separate entries. Local verification: **104 tests across 25 files**, strict checking, production build, both benchmark runners and **two isolated Edge browser tests pass**. Generic component persistence, material remapping, scheduler checkpoint timing, independent technical Studio and broader release gates remain open. See [testing and limitations](docs/TESTING.md), [current audit](docs/ENGINE_AUDIT.md), [feature parity](docs/FEATURE_PARITY.md), [query API](docs/AUTHORITATIVE_QUERIES.md) and [benchmarks](docs/BENCHMARKS.md).

A modular, high-performance, browser-based 3D voxel world engine and world creation studio built with TypeScript (strict mode), Three.js, React, Zustand, Vite, Web Workers, and IndexedDB.

## Features Implemented

- **True 3D Isometric Voxel Rendering & Visual Atmosphere**:
  - `THREE.OrthographicCamera` at 45° azimuth and ~35.264° elevation with smooth damped panning, zooming, 90° snapping (`Q`/`E`), free-orbit mode, and top-down orthographic mode.
  - **Dynamic Time-of-Day & Atmospheric Lighting**: Sunrise, noon, sunset, and night lighting with optional automatic day/night cycle.
  - **Animated Water & Depth/Shoreline Shading**: Shallow tropical turquoise near shorelines, deep ocean sapphire offshore, and subtle animated surface ripples via WebGL shader hooks.
  - **3D Micro-Voxel Shapes & Emissive Pass**: Dedicated emissive rendering pass for `Glow Crystal`, `Lantern`, and `Lava`, plus 3D multi-box geometry for `Wildflower` meadows, crystal clusters, and iron-framed lanterns.
- **36-Material Voxel Registry (`IDs 0–35`)**:
  - Terrain & Sediment: `Air`, `Grass`, `Dirt`, `Stone`, `Sand`, `Water`, `Gravel`, `Snow`, `Ice`, `Bedrock`, `Clay`, `Mud`, `Dry Grass`, `Dark Stone`, `Sandstone`, `Terracotta`, `Granite`, `Limestone`, `Mossy Stone`.
  - Minerals & Glowing: `Coal Ore`, `Iron Ore`, `Glow Crystal`, `Lava`, `Lantern`.
  - Multi-Species Flora: `Oak Wood`, `Leaves`, `Pine Wood`, `Pine Needles`, `Birch Wood`, `Blossom Leaves`, `Cactus`, `Wildflower`.
  - Building Materials: `Timber Planks`, `Cobblestone`, `Terracotta Brick`, `Glass`.
- **Deterministic Multi-Stage World Generation (Stages A–H)**:
  - Continents, Single Island, Archipelago, Supercontinent, Inland, and Flat archetypes; FBM hills, valleys, and ridged mountains; climate maps; 14 biomes; mineral veins & deep magma; 3D caves; and order-independent cross-chunk oak, birch, blossom, pine, tropical trees, bushes, ribbed cacti, and wildflowers.
- **Cellular Fluid & Granular Block Physics**:
  - **Water & Lava Flow**: Placed Water (spreads up to 7 blocks) and Lava (viscous, spreads up to 4 blocks) flow downward off ledges and across flat surfaces continuously until enclosed or until their source block is removed—upon removal, all downstream waterfalls and pools drain cleanly back to Air.
  - **Mineral Reactions**: Water meeting Lava solidifies into `Dark Stone` (on Lava sources) or `Cobblestone` (on flowing Lava).
  - **Falling Granular Blocks**: Digging support from under `Sand` or `Gravel` (or placing them midair) causes them to fall vertically under gravity onto solid terrain below.
- **Autonomous Spawning, Mortality & Refined Behaviors**:
  - **Entity Physics & Mortality**: Grounded creatures obey gravity, suffer lethal fall damage from high drops, drown if trapped submerged (`crab` is amphibious, `explorer` swims buoyantly), burn in `Lava`, and display floating HP bars + death collapse animations before despawning.
  - **Forest Stag (`deer`)**: Grazes meadows/wildflowers to heal, routes around cliffs & lava via multi-ray steering, keeps herd cohesion, and sprints away from wolves or explorers.
  - **Meadow Sheep (`sheep`)**: Social flocker that gathers into herds, grazes grass to heal, panics when hurt, and flees from wolves.
  - **Timber Wolf (`wolf`)**: Territorial predator that stalks, chases, and attacks deer, sheep, or explorers in melee combat, recovering HP/energy and resting after kills.
  - **Shore Crab (`crab`)**: Amphibious tidal scuttler moving laterally along sandy beaches and shallow sea floors, retreating into water if startled.
  - **Sky Hawk (`bird`)**: Soars in thermal arcs above canopies, perches on tree leaves, and flushes immediately if startled or if foliage breaks.
  - **Luminous Wisp (`wisp`)**: Bioluminescent spirit that orbits `Lantern` or `Glow Crystal` blocks, avoids lava heat, and gently heals nearby peaceful creatures.
  - **Voxel Explorer (`explorer`)**: Terrain pioneer that climbs slopes, swims across water, avoids lava hazards, investigates landmarks, and counter-attacks wolves.
- **High-Performance Chunk Streaming & Greedy Meshing**:
  - `32³` `Uint16Array` chunks, full lifecycle (`UNLOADED → QUEUED → GENERATING → GENERATED → MESHING → READY → RENDERED`), sky-chunk & empty-chunk fast-paths, compact `S×S` worker boundary slabs, 4-corner vertex AO, and LRU cache eviction.
- **Civilizations, Sentient Races & Autonomous Building**:
  - **5 Sentient Races + Rune Golems (`16` Total Species, `120` Active Cap)**: `Human` (kingdom builders & balanced mages), `Elf` (canopy archers & nature healers), `Orc` (aggressive warbands & fire shamen), `Dwarf` (stonework guilds & forge artisans), **`Dragonoid`** (draconic apex race stronger than all mortal races with 75% fire resistance, winged horned 3D models, peaceful Dragon kinship, and the power to command nearby Dragons), plus summoned `Rune Golems`.
  - **Floating Damage Values & Personal Stat Sheets**: Armor, critical hits, elemental & fire resistances, XP/leveling (`Lv.1–20`), floating 3D damage/heal numbers (`-46`, `-74!`, `+42`), and a full renameable **Personal Stat Sheet** per creature/citizen (`STR`, `AGI`, `VIT`, `INT`, `SPI`, `ATK`, `DEF`, `MAG`, `CRIT`, `SPD`, `FRES`, kills, damage dealt, blocks built, resources gathered).
  - **Rich Civilized AI & Construction**: Workers gather and physically haul resources back to town, citizens rest at night or when fatigued, wounded units retreat to heal, guards rally to distressed allies, spar to gain XP, patrol perimeters, socialize, and build race-themed blueprints bottom-up voxel by voxel.
  - **Starter Human Outpost**: Each newly generated world auto-founds a starter Human outpost near the center island so settlements, construction, and civilization activity come alive immediately.
- **Dragons & Elemental Magic (`SpellSystem`)**:
  - **3 Apex Dragon Species**: `Fire Dragon` (Fireball breath), `Frost Dragon` (Frost Nova freeze breath), and `Crystal Dragon` (chain Lightning strikes), orbiting thermal arcs, diving onto targets, and retreating to roost when wounded.
  - **Terrain-Altering Elemental Magic**: Projectiles, shockwave rings, jagged lightning bolts, `Fireball` (melts Ice, ignites Lava pools), `Frost Nova` (freezes Water to Ice & dusts Snow), `Nature Bloom` (restores fertile Grass & Wildflowers), `Heal Wave`, `Lightning`, `Meteor` (blasts molten craters), and `Summon Golem`.
- **Unit Commander & 2.5D Voxel A* Pathfinding**:
  - **Command Tool (`7`)**: Left-click or drag a marquee box to select multiple units, and right-click terrain or hostile units to issue **Move**, **Attack**, or **Gather** orders with visual waypoint beacons and 2.5D A* pathfinding around walls, cliffs, and lava.
  - **Stance & Build Controls**: Switch unit stances (`Aggressive` / `Defensive` / `Passive`) and queue faction buildings (`Cottage`, `Watchtower`, `Forge`, `Shrine`) from the Commander HUD & Inspector.
- **God Mode Toolkit (`8`)**:
  - **17 Divine Powers** across 4 tabs: Terrain Shaping (`Raise`, `Lower`, `Smite`, `Oasis`), Miracles & Disasters (`Great Heal`, `Meteor`, `Firestorm`, `Blizzard`, `Lightning`), Civilizations (`Found Human`, `Found Elf`, `Found Orc`, `Found Dwarf`, `Raze Territory`), and Mythic Summons (`Fire/Frost/Crystal Dragons`, `Rune Golem`), plus `1x / 2x / 5x` simulation speed controls.
- **Reusable Modular Engine Architecture (`v0.3.0`)**:
  - **Public Engine SDK (`src/engine/index.ts`)**: Renderer-independent `EngineRuntime`, `WorldDataStore` / `WorldQueryService`, `EntityWorld` + `EntitySpatialIndex`, `EngineEventBus`, `SystemScheduler`, `PluginManager`, `ContentRegistry`, and modular `v3` persistence.
  - **Two Reference Applications + Headless Mode**: **App A** (Voxel: Fantasy, default) using FantasyApplication services and a presentation-only FantasyViewport around one EngineRuntime; **App B** (`TerrainSandboxApp`, accessible via `App B` button or `?app=terrain`) running only `StandardMaterialsPlugin` on the same engine; and `runHeadlessSimulation()` for zero-DOM server/CLI simulation.
- **World Creation Studio UI & Full Persistence (v2 / v3)**:
  - Full-viewport studio with Configuration sidebar, 2D interactive World Overview Minimap (click to jump camera), World, Settlement & Unit Inspector (`Follow`, `Stance`, `Queue Build`, `Despawn`), Visualization Modes (`Natural`, `Biome`, `Elevation`, `Temperature`, `Humidity`, `Mineral Resources`, `Territories`, `Chunk Boundaries`, `Wireframe`), Sculpt/Build/Command/God Tools (`1`–`8`), PNG Snapshot capture, **v3 IndexedDB Save / Save As / 60s Autosave** (persisting terrain edits, settlements, build queues, factions, entities, fluids, magic, and world calendar), legacy v1 migration, and `.voxelworld.json` Export/Import.

## Setup & Commands

```bash
npm ci            # Install exact locked dependencies
npm run dev       # Start Vite development server
npm run test      # Run Vitest automated test suite
npm run typecheck # Run strict TypeScript check (tsc --noEmit)
npm run build     # Typecheck + production Vite bundle
npm run benchmark # Seeded report-only world/query benchmarks
npm run benchmark:entities # Passive storage and real wildlife workloads
npx playwright install chromium # Isolated test browser
npm run test:browser -- --project=chromium # Browser/WebGL integration
npm run test:browser -- --project=msedge   # Installed Edge alternative
```

## Camera & Viewport Controls

| Input | Action |
|---|---|
| `W A S D` / Arrow Keys | Pan across terrain relative to camera direction |
| Mouse Wheel | Smooth zoom in / out |
| Middle Mouse Drag / `Shift + Left Drag` | Pan viewport |
| Right Mouse Drag | Rotate azimuth (and elevation in Free Orbit mode) |
| `Q` / `E` | Rotate camera 90° left / right |
| `Home` | Reset camera to world center |
| `F` | Focus camera on hovered/selected voxel or follow selected creature |
| `1` – `8` | Switch tools: Inspect / Place / Remove / Paint / Level / Spawn / Command / God Mode |
| Drag / Right-Click (`Command` mode) | Drag marquee box to select units; right-click ground/enemy to Move, Attack, or Gather |
| `Alt + Left Click` | Eyedrop material from clicked voxel |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo voxel edits |
| Left Click | Inspect voxel/creature, sculpt terrain, or spawn creature |
