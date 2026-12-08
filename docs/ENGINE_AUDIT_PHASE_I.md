# Archived Phase I audit - historical findings only

Superseded by ENGINE_AUDIT.md. Resolved defects and old verification counts below describe the pre-Phase-II implementation.

# Voxel Engine audit

## Current inspection — 2026-12-08, v0.3.1 increment

The active project initially matched the clean nested Git checkout at commit `8722e75` (`origin: ShimalRas/Voxel`). Git is available through GitHub Desktop's bundled executable, although absent from PATH. No AGENTS.md files were found. Existing source changes were not overwritten.

Verified baseline: **72 tests / 19 files**, strict typecheck, and production build passed. Current verification: **86 tests / 21 files** and production build passed. The bundle-size warning already existed. Local checks used installed Node v26.14.0, TypeScript 5.9.3, Vitest 3.2.7 and Vite 7.3.8. See [testing](TESTING.md) and [benchmarks](BENCHMARKS.md).

Inspected runtime ownership and UI entry points; world/chunk/worker services; procedural stages and vegetation stamps; entity/component/spatial ownership and behavior scans; civilization/navigation; persistence/migration and plugins; clock/scheduler; renderer lifecycle; existing tests and documentation. Baseline inventory remains 36 materials, 16 species, 17 divine powers, eight pack plugins, six archetypes, 14 biomes and a 120-active-entity cap.

| Directive issue | Current evidence | Status after this increment |
| --- | --- | --- |
| Duplicate orchestration | Fantasy viewport creates `VoxelEngine`; Terrain/headless create `EngineRuntime` | Confirmed; Fantasy now shares `WorldDataStore`, full runtime ownership migration pending |
| Procedural vegetation mismatch | Point sampling omitted Stage H | Fixed and tested using shared stamp evaluation; representative old chunk hashes retained |
| Procedural-only surface query | Original `getSurfaceHeight` returned `sampleColumn.surfaceY` | Fixed with explicit current/generated terrain, solids, roofs, water and walkable floors |
| Spatial integration | Behavior scans remain; Transform removal leaves index data; wildlife sync lacks despawn reconciliation | Confirmed; pending |
| Persistence split | GUI calls v2 export/IndexedDB APIs; runtime uses v3; generic ECS components are absent from runtime saves | Confirmed; migration pending; existing v1/v2/v3 unit tests pass |
| Time consistency | Wildlife context supplies `0.4`; daylight increments independently from calendar | Confirmed; pending |
| Global registry use | Query, fluid, behavior, worker and save validation paths | Query/write validation fixed; remaining paths and namespace remapping pending |
| Scheduler correctness | `budgetMs` unused; missing/cross-phase dependencies ignored; per-system remainder reset; runtime copies requested to effective speed | Confirmed; pending |
| Navigation | Open Map is scanned for lowest score; 2D keys; path arrays carry no outcome/revision | Confirmed; progressive replacement pending |
| Resource lifecycle | Worker cancellation/disposal and geometry caches have tests | Existing tests pass; actual browser/GPU/memory stress remains unverified |

The roadmap's earlier claim of a completed single-runtime release gate was inaccurate. [Migration design](RUNTIME_MIGRATION.md), [boundaries](ENGINE_BOUNDARIES.md), [known issues](KNOWN_ISSUES.md) and [parity gates](FEATURE_PARITY.md) supersede that claim. This is a coherent verified foundation increment, not a completed v0.3.1 release.

## Historical Phase A audit (superseded baseline)

The following is retained as history. Its counts, severities and unresolved statuses describe an earlier implementation and must not be treated as the current audit above.

**Audit Date:** 2026-12-08  
**Verified Baseline:**
- `npm run typecheck` (`tsc --noEmit`): Passed (`0` errors)
- `npm run test` (`vitest run`): **10 test files, 45 tests passed**
- `npm run build` (`tsc --noEmit && vite build`): Clean production bundle (`9.73s`)
- Registered voxel materials: **36** (`VoxelId 0..35`)
- Entity species: **15** (7 wildlife/pioneer + 4 faction races + Rune Golem + 3 dragons)
- Active entity population cap: **120** (`MAX_ACTIVE_ENTITIES`)
- Fixed simulation clock: **20 Hz** (`SimulationClock`)
- Divine powers: **16** (`GodPowers.ts`)

---

## Executive Severity Summary

| Severity | Count | Summary |
|---|---|---|
| **P0 (Critical)** | 3 | Incomplete world persistence loses living civilizations/entities; construction consumes resources before validating site; unbounded `THREE.BoxGeometry` GPU leak in `EntityRenderer`. |
| **P1 (High)** | 7 | `SimulationClock` time-debt accumulation & missing serialization; simulation coupled to loaded render chunks; `WorkerPool` epoch/error/callback leaks & omitted `geologicalResourceDensity` worker cache key; `EffectsRenderer` material leak & per-frame mesh churn; water greedy-quad wave tearing & depth-color seams; `WorldGenerator` sky fast-path tree clipping & redundant noise re-sampling; UI `timeOfDay` slider/save ID collisions & high-frequency React re-renders. |
| **P2 (Medium)** | 14 | Corner AO chunk-seam dropouts; `elevation` bucket overflow `> 255`; buried `GlowCrystal` hidden faces; coastline `cont=0` vertical shelf step; pine tree inverted tip; `shadowQuality` update gaps on existing meshes; camera blur sticky drag & vertical pan foreshortening; `boundaryType` `'finite'`/`'void'` equivalence; unvalidated JSON import `edits`; unhandled IndexedDB delete rejection; synchronous `URL.revokeObjectURL`; unvalidated per-face hex parsing; unculled micro-voxel faces; redundant `Free` geometry/frustum allocations in `SceneRenderer`. |
| **P3 (Low)** | 6 | Unused `generatorVersion` and `worldRevision`; frame-rate-dependent wisp rotation; unconditional `updateProjectionMatrix()` per frame; `WorldModal` stale seed & Escape handling; `WorkerPool.dispose()` retains fallback generator; responsive cutoff hiding Time-of-Day below `lg`. |

---

## Detailed Subsystem Audit

### 1. Persistence (`src/engine/persistence/WorldStorage.ts`, `src/engine/world/VoxelEditStore.ts`)
- **Current implementation:** IndexedDB store (`VoxelWorldEngineDB`, version 1) storing `SavedWorldRecord { id, name, seed, updatedAt, config, edits }`. `VoxelEditStore` sparsely stores `Map<chunkKey, Map<localIdx, voxelId>>`.
- **Verified functionality:** Voxel edits serialize/deserialize compactly and restore onto deterministic base chunks.
- **Confirmed bugs & limitations:**
  - **`[P0]` Complete simulation state loss (`WorldStorage.ts:8-15`, `VoxelEngine.ts:924-946`):** Factions, diplomatic treaties, stockpiles, settlements, active construction queues, entities, simulation clock ticks, fluids, and spells are not persisted. Loading a saved world calls `seedInitialEcosystemAndSettlements()`, discarding developed civilizations and spawning a replacement starter settlement.
  - **`[P1]` Save slot ID collisions & silent edit wipe (`App.tsx:33-43`):** ID derives solely from slugified `worldName + seed`; handling regeneration without `edits` resets to zero edits which can overwrite the IndexedDB slot on next Save.
  - **`[P2]` Missing import schema/bounds validation & unhandled promise rejections (`App.tsx:95-117, 146-151`, `WorldModal.tsx:33-40`):** Imported `edits` entries are passed unvalidated into `editStore.deserialize()`; `deleteSavedWorldFromIndexedDB` lacks `try/catch`; synchronous `URL.revokeObjectURL` risks cancelling downloads in Firefox/Safari.
- **Recommended changes:** Introduce `SavedWorldRecordV2` (`formatVersion: 2`) with `WorldSimulationSnapshotV2`, v1 → v2 migration, `validateChunkEdits`, Save As, autosave, and atomic unique save IDs (`v0.2`).

### 2. Civilization, Construction & Accounting (`SettlementManager.ts`, `FactionManager.ts`, `BlueprintLibrary.ts`, `RaceDefinitions.ts`, `Pathfinder.ts`)
- **Current implementation:** `FactionManager` tracks 4 races (`human`, `elf`, `orc`, `dwarf`), resource stockpiles (`wood`, `stone`, `ore`, `crystal`), and pairwise relations (`allied`/`neutral`/`hostile`). `SettlementManager` founds settlements, queues golden-angle perimeter buildings (`town_hall`, `cottage`, `watchtower`, `forge`, `shrine`), and grows citizen count up to `populationCap`.
- **Confirmed bugs & limitations:**
  - **`[P0]` Resource consumption before site validation (`SettlementManager.ts:135-150`):** `tryAutoQueueBuilding()` executes `factionManager.consumeResources(settlement.factionId, cost)` **before** checking `surfaceY <= world.getSeaLevel()`, slope, bounds, or building overlap. Rejected build sites permanently destroy faction resources. Furthermore, no reservation or cancellation refund exists.
  - **`[P1]` Repetitive circular layout & limited economy (`SettlementManager.ts:142-151`):** Golden-angle rings lack district planning, agriculture, or local trade; citizens lack persistent names, traits, families, and skill progression (`v0.6`–`v0.8`).
  - **`[P2]` Uncached per-tick A* searches (`Pathfinder.ts`, `CitizenBehavior.ts:102-115`):** Bounded 2.5D A* runs cleanly around walls/lava/water, but recalculates paths every movement tick over long distances without route caching or pathfinding tick budgets (`v0.3`).
- **Recommended changes:** Implement `ConstructionSiteRegistry`, pre-validate full footprint (bounds, sea level, slope, overlap, foundation, entrance), atomically reserve resources (`reserveResources` / `consumeReservedResources` / `releaseReservedResources`), and refund on cancellation (`v0.2`).

### 3. Rendering, Entities & Effects (`SceneRenderer.ts`, `EntityRenderer.ts`, `EffectsRenderer.ts`, `ChunkMeshBuilder.ts`, `GreedyMesher.ts`)
- **Current implementation:** Three.js WebGL renderer with ACESFilmic tone mapping, 3-light rig, opaque/transparent/emissive chunk passes, vertex AO, articulated voxel creature models, billboarded HP bars, and animated spell effects.
- **Confirmed bugs & leaks:**
  - **`[P0]` Unbounded `BoxGeometry` GPU leak (`EntityRenderer.ts:74-88, 404-409, 484-498`):** `makeBox()` allocates a fresh `THREE.BoxGeometry` on every entity build and pushes it into `sharedGeometries` without deduplication by `(w, h, d)`. Entity despawns, role promotions, and `clear()` never dispose them, leaking GPU buffers until full engine shutdown.
  - **`[P1]` `EffectsRenderer` material leak & per-frame mesh churn (`EffectsRenderer.ts:34-48, 60, 95`, `EntityRenderer.ts:397`):** Decaying spell opacities `${color}:${opacity.toFixed(2)}` create dozens of undisposed `MeshBasicMaterial` instances per color; `clear()` + `new THREE.Mesh(...)` runs at 60 Hz for effects and selection rings.
  - **`[P1]` Water & transparent rendering defects (`SceneRenderer.ts:92-128`, `GreedyMesher.ts:403-436, 749, 760-771`):**
    1. Greedy-merged water quads only sample wave displacement at corners, causing T-junction tears and vertical gaps against waterfall sides.
    2. `VoxelId.Glass` shares `transparentMaterial` and therefore animates with water wave displacement.
    3. `computeWaterColor()` depth checks up to 3 blocks below using only a 1-voxel vertical neighbor halo, creating depth-color bands at `y = 32` chunk borders.
    4. Unloaded neighbors render temporary boundary water walls; `depthWrite: false` sorts at chunk granularity.
  - **`[P2]` Corner AO seams, `elevation` > 255 overflow, `shadowQuality` update gaps, per-frame allocations (`GreedyMesher.ts:287-346, 451-454`, `SceneRenderer.ts:193-288, 424-429`).**
  - **`[P3]` Frame-rate-dependent wisp rotation (`EntityRenderer.ts:462`).**
- **Recommended changes:** Deduplicate `BoxGeometry` by dimensions and pool selection rings/effect meshes/quantized materials in `v0.2`; resolve water shader/glass split, corner halo slabs, and mesher noise caching in `v0.3`–`v0.4`.

### 4. Simulation Clock, Fluid Physics & Entity Scalability (`SimulationClock.ts`, `FluidSimulator.ts`, `SpawnManager.ts`, `EntitySystem.ts`, `EntitySpecies.ts`)
- **Current implementation:** `SimulationClock` runs fixed 20 Hz ticks (`maxStepsPerFrame = 8`, `speedMultiplier` `0.5–5`). `FluidSimulator` simulates bounded per-tick water/lava flow, source-removal draining, obsidian/cobblestone reactions, and falling sand/gravel. `SpawnManager` updates up to 120 entities via linear registry iteration.
- **Confirmed bugs & limitations:**
  - **`[P1]` Unbounded `accumulator` debt spiral (`SimulationClock.ts:54-69`):** Under sustained slow frames or high speed multipliers, `maxStepsPerFrame = 8` caps execution without draining excess `accumulator`, building permanent backlog; lacks serialization, `stepOnce`, calendar, and background-tab reset.
  - **`[P1]` Simulation coupled to loaded chunks (`VoxelEngine.ts:197-218`, `ChunkManager.ts:199-214, 411-414`):** `getVoxel` returns `undefined` and `setVoxelFromSimulation` drops edits in unloaded chunks.
  - **`[P1]` Linear `EntityRegistry.getAll()` O(N²) neighborhood scans (`EntitySystem.ts`, `BehaviorUtils.ts`):** Prevents scaling cleanly to `250–5,000` entities without spatial hashing (`v0.3`).
  - **`[P2]` Fluid state not persisted (`FluidSimulator.ts`):** Active `waterQueue`/`lavaQueue`/`fallingQueue`/`fluidMeta` are lost on save.
- **Recommended changes:** Clamp simulation backlog, add calendar & serialization (`v0.2`); persist unloaded `setVoxelFromSimulation` writes to `EditStore` (`v0.2`); decouple authoritative world data and add spatial hash index & LOD tiers (`v0.3`).

### 5. Worker Pool & Chunk Streaming (`WorkerPool.ts`, `chunkWorker.ts`, `ChunkManager.ts`, `Chunk.ts`)
- **Current implementation:** Pool of module Web Workers transferring `Uint16Array` chunk data and 12 typed mesh arrays with epoch tracking and Node/SSR synchronous fallback.
- **Confirmed bugs & race conditions:**
  - **`[P1]` Omitted `geologicalResourceDensity` in worker generator cache key (`chunkWorker.ts:10-39`):** Changing ore density reuses stale worker `WorldGenerator`.
  - **`[P1]` Epoch forging & callback leaks (`WorkerPool.ts:54-97, 221-226`):** `worker.onerror` tags errors with `this.currentEpoch` instead of the job's epoch; `cancelEpoch()` leaves in-flight callbacks attached; `setWorkerCount()` leaks callbacks of terminated slots and strands queue if set to `0` or misses `pumpQueue()`.
  - **`[P2]` Structured-cloning boundary slabs & slow `queue.shift()` (`WorkerPool.ts:129, 139`).**
- **Recommended changes:** Track `activeJobEpoch` per worker slot, purge stale callbacks on epoch reset & worker reconfiguration, include full config key in `chunkWorker.ts` (`v0.2`).

### 6. World Generation Pipeline (`WorldGenerator.ts`, Stages A–H)
- **Current implementation:** Deterministic multi-stage Simplex/FBM/Ridged pipeline supporting 6 archetypes, 14 biomes, caves, ore veins, and cross-chunk vegetation.
- **Confirmed bugs & bottlenecks:**
  - **`[P1]` Sky fast-path clips overhanging cliff canopies (`WorldGenerator.ts:86-88`):** `maxSurfaceY` checks only local chunk columns, omitting taller neighboring cliffs within `MAX_CANOPY_RADIUS = 3`.
  - **`[P1]` Redundant per-column FBM evaluation in `GreedyMesher.ts:356-365` & `VegetationGenerator.ts:74, 158`.**
  - **`[P2]` Coastline vertical shelf at `cont = 0` (`ElevationGenerator.ts:113`), buried `GlowCrystal` underground triangles (`GeologyGenerator.ts:88-90`), pine crown inverted tip (`VegetationGenerator.ts:249-269`), Phase 1 Hydrology stub (`HydrologyGenerator.ts`), `boundaryType` `'finite'`/`'void'` equivalence.**
  - **`[P3]` Unused `generatorVersion` (`types/world.ts:35`), dry coastal caves below sea level (`CaveGenerator.ts:27`).**
- **Recommended changes:** Scheduled in `v0.4 — Geography and rendering`.

### 7. Core Orchestrator, Camera & Studio UI (`VoxelEngine.ts`, `IsometricCameraController.ts`, `studioStore.ts`, `App.tsx`, `TopToolbar.tsx`, `WorldModal.tsx`, `EngineViewport.tsx`)
- **Current implementation:** Clean engine/React separation (`src/engine/` has zero React imports); full-viewport dark studio with collapsible Config & Inspector sidebars, Minimap, Edit/Command/God Mode toolbars, and keyboard shortcuts.
- **Confirmed issues:**
  - **`[P1]` `timeOfDay` slider vs `autoDayNight` desync (`TopToolbar.tsx:66, 224-233`, `EngineViewport.tsx:120-126`).**
  - **`[P1]` 8.3 Hz unconditional state broadcasts (`VoxelEngine.ts:1072-1116`):** Emits fresh diagnostics and faction/settlement arrays even while paused.
  - **`[P2]` Sticky pointer drag on window blur (`VoxelEngine.ts:416-418`), uncompensated vertical isometric pan speed (`IsometricCameraController.ts:159-168`), fixed near/far planes ignoring `voxelSize`, config edits wiping voxel/settlement state (`App.tsx:25-31`).**
  - **`[P3]` Dead `worldRevision` counter (`studioStore.ts:21`), hidden Time-of-Day below `lg` (`TopToolbar.tsx:216`), stale `WorldModal` create seed.**

---

## Release Dependency Map

| Issue Class | Target Release | Focus |
|---|---|---|
| Complete v2 Persistence & Migration | **v0.2** | `WorldStorage.ts`, `persistence.ts`, subsystem serializers, `App.tsx`, `WorldModal.tsx` |
| Construction Validation & Resource Reservation | **v0.2** | `FactionManager.ts`, `SettlementManager.ts`, `GodPowers.ts`, `VoxelEngine.ts` |
| Clock Reliability, Backlog Clamping & Calendar | **v0.2** | `SimulationClock.ts`, `VoxelEngine.ts`, `TopToolbar.tsx`, `BottomStatusBar.tsx` |
| GPU Leak, Worker Race Conditions & Lifecycle | **v0.2** | `EntityRenderer.ts`, `EffectsRenderer.ts`, `WorkerPool.ts`, `chunkWorker.ts`, `ChunkManager.ts` |
| Authoritative Data / Sim Regions / Spatial Hash / LOD | **v0.3** | `WorldDataStore`, `SimulationRegionManager`, `EntitySpatialIndex`, `WorldQueryService` |
| Atlas, Rivers, Water Rendering, Biomes & Lighting | **v0.4** | `WorldGenerator`, `HydrologyGenerator`, `GreedyMesher`, `SceneRenderer` |
| Seasons, Weather, Ecosystem & Entity Needs/AI | **v0.5–v0.6** | `WorldCalendar`, `WeatherSystem`, `EcosystemManager`, Needs/Traits/Pathfinding |
| Economies, Kingdoms, Magic, Sandbox Rules & 1.0 | **v0.7–v1.0** | `Economy`, `Diplomacy`, `Magic`, `WorldRules`, Benchmarks |
