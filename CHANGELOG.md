# Changelog

All notable changes to the **Voxel World Engine** are documented in this file.

## Unreleased - v0.3.1 stabilization (not release-ready)

- Unified Fantasy, Terrain and headless ownership under EngineRuntime; FantasyApplication services validate commands and provide detached snapshots. FantasyViewport retains presentation controls without a second clock/manager loop.
- Preserved default Fantasy population, starter settlement, update order and 20 Hz settlement policy; exact seeded initial/40-tick compatibility snapshots remain unchanged.
- Migrated graphical IndexedDB/import/export/autosave to modular v3. Added real WebGL graphical/headless round-trip and app-switching tests.
- Reconciled entity death/despawn/removal/reset, bounded wildlife perception, authoritative time access, scheduler dependency/remainder handling and measured effective speed.
- Removed the engine-to-application compatibility export. Split graphical SDK exports into engine/rendering; moved legacy entity projection into modules/ecology. Added four architecture tests and isolated default runtime registry definitions.
- Added entity benchmarks, CI browser/entity jobs and synchronized engineering documentation. Current local unit/integration suite: 104 tests in 25 files; strict checking/build and world benchmarks pass. See docs/TESTING.md for browser execution and limitations.
- Generic component persistence, material remapping, scheduler checkpoint timing, worker registry independence, dedicated Studio and broader release verification remain open. Package/engine version stays 0.3.0.

## [0.3.0] - 2026-12-08 — Reusable Modular Engine Architecture

### Added
- **Authoritative World Data & Split Chunk Pipeline:** Added renderer-free `WorldDataStore` & `WorldQueryService` (explicit `'available' | 'procedural' | 'pending' | 'out-of-bounds'` statuses + atomic transactions) and extracted `ChunkDataStore`, `ChunkCache`, `ChunkGenerationService`, `ChunkMeshService`, `ChunkStreamingManager`, and `ChunkRenderManager` while preserving 100% of `ChunkManager` APIs.
- **Renderer-Independent Runtime, EventBus & System Scheduler:** Added `EngineRuntime` (works headlessly via `NullRenderBackend` or visually via `ThreeRenderAdapter`), `EngineEventBus` (`13` typed lifecycle events + namespaced custom events + per-owner cleanup), and phase/frequency-ordered `SystemScheduler`.
- **Plugin Framework & Extracted Gameplay Pack:** Added `PluginManager` (topological dependency resolution, duplicate/missing/cycle errors, automatic cleanup) and extracted 8 modular plugins under `src/plugins/` (`StandardMaterialsPlugin`, `FluidPhysicsPlugin`, `WildlifeEcologyPlugin`, `FantasySpeciesPlugin`, `RpgProgressionPlugin`, `ElementalMagicPlugin`, `CivilizationPlugin`, `GodModePlugin`).
- **Component Entity Framework & Spatial Hash:** Added `EntitySpatialIndex` (radius/box/nearest spatial queries) and `EntityWorld` with reusable core components + `syncLegacyEntity` bridge.
- **Modular Persistence (`v3`), Engine SDK & Reference App B:** Added `ContentRegistry`, namespaced `VoxelRegistry` mappings, `SavedWorldRecordV3` (with `v1`/`v2` migration & unknown plugin preservation), public SDK `src/engine/index.ts`, headless runner `src/examples/headlessSimulation.ts`, and **Reference App B** (`TerrainSandboxApp` terrain-only sandbox via `?app=terrain` or toolbar button).
- Added 4 v0.3 test suites (`tests/worldData.test.ts`, `tests/plugins_scheduler_events.test.ts`, `tests/spatial_ecs.test.ts`, `tests/headless_modular.test.ts`), reaching **19 test files, 72 passing tests**.

## [0.2.1] - 2026-12-08 — Dragonoids, Damage Values, Stat Sheets & Civilized AI

### Added
- **Dragonoid Race & Dragon Kinship:** Added `dragonoid` across species (`16` total), races (`5` faction races), `GodPowers` (`found_dragonoid`, `17` powers), obsidian/granite/crystal blueprints, and `EntityRenderer` winged horned 3D models. Dragonoid settlements spawn a bonded guardian Dragon, Dragons and Dragonoids never target or harm each other (including spell splash), and Dragonoids rally/command nearby unbound or allied Dragons in battle and Commander marches.
- **Combat Math & Floating 3D Damage Popups:** Added `computeMeleeDamage`, physical/fire/magic resistance mitigation, crits (`!`), XP progression (`grantEntityXp`, levels `1–20`), and pooled canvas-sprite floating damage & heal numbers in `EffectsRenderer`.
- **Personal Stat Sheets & Inspector UI:** Added deterministic race naming (`EntityStats.ts`), personality traits, live `activityDetail`, core attributes (`STR/AGI/VIT/INT/SPI`), derived stats (`ATK/DEF/MAG/CRIT/SPD/FIRE RES`), lifetime tallies (`Kills`, `Dmg Dealt`, `Blocks Built`, `Gathered`), and inline unit renaming in `InspectorSidebar.tsx`.
- **Expanded Civilized Behaviors:** Added worker resource hauling loops (`gather` → `haul`), wounded `retreat`, nighttime & fatigue `rest`, guard distress `rally`, border patrols, guard sparring (`train`), `socialize`, and hostile warband raids (`CitizenBehavior.ts`).
- Added `tests/dragonoids_stats.test.ts` (bringing the automated test suite to **15 files, 62 passing tests**).

## [0.2.0] - 2026-12-08 — Engine Stabilization

### Added
- Comprehensive subsystem audit in `docs/ENGINE_AUDIT.md`, v0.2–v1.0 roadmap in `docs/DEVELOPMENT_PLAN.md`, persistence specification in `docs/PERSISTENCE_FORMAT.md`, and `.gitignore`.
- Versioned world save format (`SavedWorldRecordV2` in `src/types/persistence.ts` & `src/engine/persistence/WorldStorage.ts`) persisting full world config, sparse voxel edits, `SimulationClock`, `timeOfDay`, `autoDayNight`, `WorldRules`, `FactionManager`, `SettlementManager` (`buildQueue` + `ConstructionSiteRegistry`), `SpawnManager` (with seeded PRNG state & entities), `FluidSimulator`, and `SpellSystem`.
- Automatic v1 → v2 save migration, corrupted-save/edit-index validation, Save As slots, configurable 60-second background autosave, delete confirmation dialog, and delayed URL blob cleanup on export.
- `SimulationClock` calendar system (`Year / Season / Month / Day HH:MM`), single-tick `stepOnce()`, speed modes up to `100x`, clock serialization/restoration, and visibility-change / blur lifecycle recovery in `VoxelEngine`.
- `ConstructionSiteRegistry` & full footprint site validator (`validateConstructionSite`) plus atomic `reserveResources` / `consumeReservedResources` / `releaseReservedResources` transaction accounting.
- 12 new regression tests across `tests/persistence.test.ts`, `tests/construction.test.ts`, `tests/simulationClock.test.ts`, and `tests/lifecycle.test.ts` (bringing the suite to **14 files, 57 passing tests**).

### Fixed
- **P0 Resource Destruction Bug:** Stopped consuming faction resources before validating construction sites; invalid sites now abort cleanly without touching stockpiles, and cancelled jobs refund unused reservations.
- **P0 GPU Geometry Leak:** Deduplicated `BoxGeometry` instances by dimensions inside `EntityRenderer` and pooled selection rings instead of allocating per-frame/per-spawn geometries.
- **P1 Effects Material Leak & Mesh Churn:** Quantized material opacity buckets and pooled Three.js effect/territory meshes inside `EffectsRenderer`.
- **P1 Simulation Clock Backlog:** Clamped excess `accumulator` debt under frame stalls and background-tab pauses while tracking `droppedTimeSeconds` and `lastTickDurationMs`.
- **P1 Worker Pool Races & Stale Generator Cache:** Fixed `WorkerPool` error epoch attribution, purged stale callbacks across `cancelEpoch` and `setWorkerCount`, cleared fallback generator on `dispose()`, and included `geologicalResourceDensity` & `generatorVersion` in `chunkWorker.ts` cache key.
- **P1 Unloaded Simulation Edit Drops:** Recorded `ChunkManager.setVoxelFromSimulation` writes into `VoxelEditStore` even for unloaded chunks so simulation edits appear when streamed.
- **P1 UI Bugs:** Resolved `timeOfDay` slider vs `autoDayNight` conflict in `TopToolbar`/`studioStore`, replaced slugified save ID collisions with unique slot IDs, fixed stale `64 active spawns` toast, and guarded async IndexedDB delete/import errors.

## [0.1.0] - Baseline Engine & Living Fantasy Foundation
- 3D isometric voxel engine, chunk streaming, greedy meshing, 36 materials, multi-stage procedural generation, fluid/granular physics, 15 species, 5 sentient races, dragons, elemental magic, unit commander (2.5D A*), and 16 God powers.
