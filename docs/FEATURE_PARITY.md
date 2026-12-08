# Feature parity tracker

## v0.3.1 release gate — open

| Area | Verification in this increment | Remaining gate |
| --- | --- | --- |
| Generation/materials | Existing tests plus exhaustive point/chunk comparisons; representative chunk hashes unchanged | Real browser workers and renderer seam comparison |
| Authoritative terrain | Current/generated terrain, solids, water, roofs, multiple floors, edits, undo/redo and reset tested | Multi-capability navigation and blueprint roof semantics |
| Fantasy integration | Facade shares world data; strict typecheck/build and original simulation tests pass | Real browser gameplay/controls and single runtime ownership |
| Terrain/headless | Existing runtime and headless integration suites pass | Full browser smoke and real graphical/headless save interchange |
| Persistence | Original migration/round-trip/unknown-plugin tests pass; save formats unchanged | Migrate GUI to v3 and persist generic components/material remapping |
| Entities/AI/construction/magic/physics | Original automated suites pass; no features intentionally removed | Shared ownership, spatial integration, time consistency and long-running scenarios |
| Rendering/lifecycle | Production build and existing geometry/worker regression tests pass | GPU/memory stress, visibility, regeneration, unload and save/load browser checks |
| CI/benchmarks | Workflow and local JSON reports added | Remote CI not executed |

**Current verification:** 86 passing tests in 21 files; production build includes passing strict typechecking. Actual browser verification is pending because the browser connection was unavailable and auto-review rejected an unrelated signed-in Edge window. A build or NullRender test is not graphical parity.

## Archived v0.2.1 → v0.3.0 tracker

The following preservation inventory records earlier claims. Labels such as "Upgraded" and "Preserved" do not establish the open migration gates above.

**Baseline Verified:** `62 tests passed across 15 files` (`npm run test`), `tsc --noEmit` (`0` errors), `vite build` clean.  
**Historical version-control note:** The outer project folder has no `.git`. An identical nested checkout exists at `Voxel/`; GitHub Desktop provides Git, although it is absent from PATH. No commit, push or release was made by this increment.

---

## Preservation Inventory

| Category | Feature / System | v0.2.1 Baseline | v0.3 Status | Notes / Adapter / Plugin |
|---|---|---|---|---|
| **Terrain & Voxels** | 36 voxel materials (`IDs 0–35`) + namespaced mapping | Verified | Preserved | `StandardMaterialsPlugin` + `VoxelRegistry` (`0..35` numeric IDs unchanged) |
| **World Generation** | Deterministic Stages A–H (6 archetypes, 14 biomes, caves, geology, cross-chunk flora) | Verified | Preserved | `WorldGenerator.sampleBaseVoxel` added without altering `generateChunkData` |
| **Chunk System** | `32³` `Uint16Array` chunks, async Web Worker pool, greedy meshing, vertex AO, LRU eviction | Verified | Preserved | `ChunkManager` refactored to compose `ChunkDataStore`, `ChunkCache`, `ChunkGenerationService`, `ChunkMeshService`, `ChunkStreamingManager` |
| **Authoritative Data** | Unloaded world queries & edits without renderer | Partial (`ChunkManager` coupled) | Upgraded | `WorldDataStore` + `WorldQueryService` (`available` / `procedural` / `pending` / `out-of-bounds`) |
| **Rendering & Camera** | Isometric locked, Free-orbit, Top-down ortho, animated water, emissive pass, screenshots | Verified | Preserved | `ThreeRenderAdapter` wraps `SceneRenderer` behind `RenderBackend`; `NullRenderBackend` for headless |
| **Fluid & Block Physics** | Water spread (7), Lava spread (4), draining, Obsidian/Cobblestone, Sand/Gravel gravity | Verified | Preserved | `FluidSimulator` + `FluidPhysicsPlugin` |
| **Wildlife & Spawning** | `deer`, `sheep`, `wolf`, `crab`, `bird`, `wisp`, `explorer`, fall/drown/lava mortality | Verified | Preserved | `WildlifeEcologyPlugin` + `SpawnManager` |
| **Sentient Races** | `human`, `elf`, `orc`, `dwarf`, `dragonoid`, `golem`, 3 Dragons (`fire`, `frost`, `crystal`) | Verified | Preserved | `FantasySpeciesPlugin` + `RpgProgressionPlugin` |
| **Dragonoid Features** | Stronger stats, 75% fire res, bonded guardian Dragon, mutual non-hostility, command Dragons | Verified | Preserved | `CitizenBehavior`, `DragonBehavior`, `SettlementManager`, `EntityStats` |
| **Magic & God Mode** | 7 spells, projectiles/bursts/bolts, floating 3D damage/heal popups, 17 divine powers | Verified | Preserved | `ElementalMagicPlugin` + `GodModePlugin` |
| **Civilizations & Builder** | Factions, diplomacy, stockpiles, `ConstructionSiteRegistry`, atomic reservation/refund, A* commander | Verified | Preserved | `CivilizationPlugin` |
| **Personal Stat Sheets** | Custom names/renaming, traits, levels `1–20`, XP, `STR/AGI/VIT/INT/SPI`, lifetime records | Verified | Preserved | `EntityStats` + `InspectorSidebar` + `RpgProgressionPlugin` |
| **Entity Scalability** | Map-backed registry + new `EntitySpatialIndex` & `EntityWorld` components | `EntityRegistry` only | Upgraded | `EntityWorld.syncLegacyEntity` bridges `SpawnManager` into spatial hash & components |
| **Persistence** | v1 → v2 migration, full v2 IndexedDB + `.voxelworld.json` Export/Import, Save As, 60s Autosave | Verified | Upgraded | `v3` modular persistence with automatic `v1` & `v2` migration + unknown plugin preservation |
| **Apps & Interfaces** | Reference App A (Fantasy World Studio) + Reference App B (Terrain-Only Sandbox) + Headless | App A only | Upgraded | App A default with `?app=terrain` & toolbar toggle for App B + `runHeadlessSimulation` |
| **Automated Tests** | 15 baseline suites (`62` tests) + v0.3 architecture/spatial/plugin/headless suites | 62 tests | Preserved + Expanded | All 62 baseline tests stay green; new v0.3 suites verify every new subsystem |
