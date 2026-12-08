# Development Progress Log

## 2026-12-08 - Phase III verification and engine boundary increment

- Inspected base commit 33d3f97 and confirmed its older GitHub workflow succeeded. Work remains in the canonical nested checkout; no commit/push/version bump was made.
- Removed engine/core/VoxelEngine's reverse application export and migrated callers to apps/fantasy.
- Split optional graphical SDK exports from the root headless SDK; RenderBackend no longer imports Three/SceneRenderer.
- Extracted the legacy entity projection into modules/ecology and documented authoritative fields/lifecycle.
- Isolated default runtime material definitions with clone/freeze and explicit replacement revisions.
- Added architecture/import graph and zero-DOM/two-runtime tests. Clean install, strict check, 104 tests/25 files and production build pass. Dated world/entity benchmark reports were executed; see BENCHMARKS.md and TESTING.md.
- Expanded CI with entity benchmark and isolated Chromium jobs/artifacts. New workflow execution remains pending.
- Synchronized stale Phase I documentation and added explicit implemented/planned ownership, material, Studio, profiler and controller documents.

## 2026-12-08 - Phase II runtime unification (commit 33d3f97)

- Added Fantasy application services and a presentation-only viewport around one EngineRuntime.
- Preserved seeded legacy population/order and added command, lifecycle, construction, combat, night-rest, persistence and magic tests.
- Fixed restored behavior RNG consumption; retained scheduler remainder in uninterrupted execution and separated requested/observed speed.
- Migrated GUI storage to v3 and added isolated Edge WebGL graphical/headless round-trip/app switching tests (two passed in the preceding phase).
- Added passive 100/250/500/1,000 entity and autonomous 20/60/100 wildlife benchmarks. The active cap stayed 120.

The entries below are historical. Their pending issues and old counts describe the earlier implementation; use TESTING.md and KNOWN_ISSUES.md for current status.

## 2026-12-08 — v0.3.1 authoritative world foundation

- Inspected the current implementation and corrected earlier documentation that claimed a completed single-runtime gate.
- Established an actual baseline: 72 tests / 19 files, typecheck and production build passed.
- Shared deterministic terrain/vegetation evaluation between point queries and chunks. Added bounded metadata/stamp caches, consistent hydrology precision and canopy handling in sky chunks.
- Added authoritative current/generated terrain, solid, roof-material, water and multi-floor walking queries with column/material/reset invalidation.
- Validated transactions/material IDs against the active query registry. Wired runtime registry options into world data.
- Started Fantasy migration by sharing `WorldDataStore`, using its generator and reading unloaded simulation voxels authoritatively. Legacy managers/clock/v2 export remain intact for later migration.
- Added two regression suites: 86 tests / 21 files pass; production build and strict checking pass. Existing bundle warning remains.
- Capped Vitest concurrency at two workers after a concurrent build/test run timed out in two existing CPU-heavy tests; the final isolated full suite passed without changing assertions.
- Added CI and report-only benchmarks with hardware/config metadata, percentiles and original chunk hashes.
- Added project vision, boundaries, migration strategy, API/query semantics, current audit, known issues, testing and benchmark notes.
- The outer project and nested Git checkout had identical baseline files. Applied the same changes to the clean checkout for GitHub Desktop review, after checking for intervening edits; no commit or push was made.
- Browser verification pending: browser connection unavailable; auto-review rejected selecting an unrelated Edge window without approval. Full runtime/persistence/spatial/time/scheduler migration remains open.

The historical checklists below record prior work; they do not imply v0.3.1 completion. See [current roadmap](DEVELOPMENT_PLAN.md).

## Status Overview

- [x] Pre-implementation workspace inspection
- [x] `docs/ARCHITECTURE.md` & `docs/DEVELOPMENT_PLAN.md` created
- [x] Milestone 1: Engine foundation
- [x] Milestone 2: Terrain rendering
- [x] Milestone 3: Procedural worlds
- [x] Milestone 4: World creation studio
- [x] Milestone 5: Advanced terrain
- [x] Milestone 6: Performance and reliability
- [x] Post-audit fixes, optimizations & studio enhancements
- [x] Visual polish, 36-block expansion, sculpting/atmosphere functions & 7-species spawning/AI
- [x] Fluid physics (Water/Lava flow & draining, Sand/Gravel gravity), creature mortality & refined AI
- [x] Phase 1: Sentient Races (`Human`, `Elf`, `Orc`, `Dwarf`, `Golem`), Faction Diplomacy, Stockpiles & Autonomous Blueprint Settlements
- [x] Phase 2: Elemental Magic (`SpellSystem`), Terrain-Altering Spells & Apex Dragons (`Fire`, `Frost`, `Crystal`)
- [x] Phase 3: Unit Commander (`Command` tool, marquee selection, Move/Attack/Gather/Build orders & 2.5D Voxel A* Pathfinder)
- [x] Phase 4: God Mode Toolkit (16 Divine Powers), Territory Visualization & `1x / 2x / 5x` Simulation Speed Controls
- [x] **v0.2 — Engine Stabilization**:
  - [x] Comprehensive subsystem audit (`docs/ENGINE_AUDIT.md`) & master roadmap (`docs/DEVELOPMENT_PLAN.md`)
  - [x] Versioned full-state persistence (`SavedWorldRecordV2`, v1→v2 migration, schema validation, Save As, 60s Autosave, `docs/PERSISTENCE_FORMAT.md`)
  - [x] Transactional construction validation, `ConstructionSiteRegistry`, atomic resource reservations & cancellation refunds
  - [x] `SimulationClock` backlog clamping, world calendar progression, single-tick stepping, `0.5x–100x` speeds & serialization
  - [x] GPU `BoxGeometry` deduplication & mesh/material pooling (`EntityRenderer` / `EffectsRenderer`), `WorkerPool` epoch/error/callback leak fixes, `chunkWorker` `geologicalResourceDensity` key fix, unloaded simulation-edit persistence (`ChunkManager`)
  - [x] Regression tests (`tests/persistence.test.ts`, `tests/construction.test.ts`, `tests/simulationClock.test.ts`, `tests/lifecycle.test.ts`)
- [x] **Dragonoids, Damage Values, Personal Stat Sheets & Expanded Civilized AI**:
  - [x] **Dragonoid Race** (`16` total species, stronger stats & 75% fire resistance, obsidian/granite/glow-crystal architecture, settlements spawn a bonded guardian Dragon, `Found Dragonoid` God power `#17`)
  - [x] **Dragon Kinship & Command**: Mutual non-hostility & zero friendly fire between Dragonoids and all Dragons; Dragonoids adopt & rally nearby Dragons in combat and escort marches
  - [x] **Damage Numbers & Combat Mitigation**: Armor defense, fire/magic resistance, critical hits, 3D floating damage & heal popups (`EffectsRenderer`), and XP/level progression
  - [x] **Personal Stat Sheets & Expanded Civilized Behaviors**: Persistent names (editable in UI), traits, levels, `STR/AGI/VIT/INT/SPI`, combat/work stats, lifetime records, worker `gather→haul` delivery loops, wounded retreat, distress rally, night rest, sparring, raids, and socializing
- [x] **v0.3.0 — Reusable Modular Engine Architecture (Milestones A–H)**:
  - [x] Feature parity audit (`docs/FEATURE_PARITY.md`) & 12-layer decoupled architecture (`docs/ARCHITECTURE.md`)
  - [x] Authoritative `WorldDataStore` & `WorldQueryService` (`available` / `procedural` / `pending` / `out-of-bounds` states, atomic transactions) + split chunk services (`ChunkDataStore`, `ChunkCache`, `ChunkGenerationService`, `ChunkMeshService`, `ChunkStreamingManager`, `ChunkRenderManager`)
  - [x] Renderer-independent `EngineRuntime`, `EngineEventBus`, `SystemScheduler`, and `RenderBackend` (`NullRenderBackend` + `ThreeRenderAdapter`)
  - [x] `PluginManager` (topological ordering, cycle/duplicate detection, auto cleanup) & extraction of 8 modular gameplay plugins (`StandardMaterialsPlugin`, `FluidPhysicsPlugin`, `WildlifeEcologyPlugin`, `FantasySpeciesPlugin`, `RpgProgressionPlugin`, `ElementalMagicPlugin`, `CivilizationPlugin`, `GodModePlugin`)
  - [x] Component-backed `EntityWorld` + `EntitySpatialIndex` (bridged to live `SpawnManager` entities via `syncLegacyEntity`)
  - [x] `ContentRegistry`, namespaced `VoxelRegistry` IDs (`core:air`, `standard:grass`, `fantasy:glow_crystal`), & modular `v3` persistence (`SavedWorldRecordV3`) with `v1`/`v2` migration & unknown plugin preservation
  - [x] Public Engine SDK (`src/engine/index.ts`), headless example (`src/examples/headlessSimulation.ts`), & Reference App B (`src/apps/TerrainSandboxApp.tsx`, Terrain-Only Sandbox)

## Verification Results

- `npm run typecheck` (`tsc --noEmit`): Passed (`0` errors).
- `npm run test` (`vitest run`): **19 test files, 72 tests passed**:
  - `tests/coordinates.test.ts` (5 tests)
  - `tests/voxelRegistry.test.ts` (2 tests)
  - `tests/noise.test.ts` (2 tests)
  - `tests/worldConfig.test.ts` (3 tests)
  - `tests/generation.test.ts` (5 tests)
  - `tests/meshing.test.ts` (6 tests)
  - `tests/chunkManager.test.ts` (3 tests)
  - `tests/entities.test.ts` (10 tests — 16 species registry & 120-entity cap, wildlife behaviors, mortality)
  - `tests/physics.test.ts` (4 tests — water spread/waterfall/source-removal drain, slower/shorter lava spread & drain, water+lava DarkStone/Cobblestone reaction, falling Sand/Gravel)
  - `tests/civilization.test.ts` (5 tests — 2.5D A* pathfinding around walls/lava, FactionManager diplomacy & stockpiles, worker blueprint construction & Move/Attack orders, Fireball/Frost Nova/Meteor terrain spells & Fire Dragon attack, God Powers)
  - `tests/persistence.test.ts` (3 tests — full v2 save/load round trip & simulation continuation, v1→v2 migration, corrupted save rejection)
  - `tests/construction.test.ts` (3 tests — invalid site rejection without resource loss, atomic reservations & cancellation refund, completion lock)
  - `tests/simulationClock.test.ts` (3 tests — pause/resume/stepOnce, lag spike & 100x backlog clamping, calendar progression & serialization)
  - `tests/lifecycle.test.ts` (3 tests — `WorkerPool` stale epoch cancellation, unloaded simulation edit persistence across chunk streaming & `resetWorld`, `EntityRenderer` `BoxGeometry` deduplication)
  - `tests/dragonoids_stats.test.ts` (5 tests — Dragonoid stat superiority, citadel + bonded dragon & strict non-hostility, Dragonoid adoption & command of dragons, damage math/resistance/popups/XP/stat-sheet persistence, worker haul/retreat/rally/night-rest behaviors)
  - `tests/worldData.test.ts` (2 tests — renderer-independent `WorldDataStore` & `WorldQueryService` explicit statuses, unloaded edits & atomic transactions)
  - `tests/plugins_scheduler_events.test.ts` (3 tests — `PluginManager` dependency resolution/cycles/cleanup, `SystemScheduler` phase/frequency ordering, `EngineEventBus`)
  - `tests/spatial_ecs.test.ts` (2 tests — `EntitySpatialIndex` brute-force parity across 500 units & stale cleanup, `EntityWorld` component queries up to 1,000 units)
  - `tests/headless_modular.test.ts` (3 tests — terrain-only headless runtime, `runHeadlessSimulation`, modular `v3` persistence & unknown plugin preservation)
- `npm run build` (`tsc --noEmit && vite build`): Clean production bundle in 5.05s (`chunkWorker` 42.18 kB, `index` 554.68 kB, `three-vendor` 485.84 kB, `react-vendor` 12.61 kB, `index.css` 38.96 kB).
