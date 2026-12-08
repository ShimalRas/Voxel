# Voxel Engine architecture

Current status: **v0.3.1 stabilization in progress**. The layer graph below is a target and a baseline inventory, not proof of full dependency separation. Fantasy still uses `VoxelEngine`; Terrain/headless use `EngineRuntime`. Both now share the world-data implementation. Read [boundaries and exceptions](ENGINE_BOUNDARIES.md), [migration strategy](RUNTIME_MIGRATION.md) and [authoritative query semantics](AUTHORITATIVE_QUERIES.md).

## 1. Architectural Overview (12 Logical Layers)

Voxel Engine v0.3 separates reusable engine infrastructure (`src/engine/`) from game-specific fantasy content packs (`src/plugins/`) and user-facing applications (`src/App.tsx`, `src/apps/TerrainSandboxApp.tsx`, `src/studio/`).

| Layer | Directory / Modules | Dependencies Allowed |
|---|---|---|
| 1. **Engine Core & Runtime** | `src/engine/core/EngineRuntime.ts`, `EventBus.ts`, `SystemScheduler.ts` | Layers 2, 3, 4 (interface only), 6, 8, 9, 10, `workers/` |
| 2. **World Data & Voxel Storage** | `WorldDataStore.ts`, `WorldQueryService.ts`, `VoxelEditStore.ts`, `ChunkDataStore.ts`, `ChunkCache.ts`, `VoxelRegistry.ts`, `ContentRegistry.ts`, `Coordinates.ts` | Pure TS + `types/` (Zero Three.js / React / Fantasy) |
| 3. **Procedural Generation** | `WorldGenerator.ts`, `terrain/`, `climate/`, `biomes/`, `geology/`, `hydrology/`, `caves/`, `vegetation/`, `noise/` | Pure TS + `WorldConfig` + `VoxelRegistry` |
| 4. **Rendering Abstraction** | `RenderBackend.ts` (`NullRenderBackend`, `ThreeRenderAdapter`), `SceneRenderer.ts`, `GreedyMesher.ts`, `EntityRenderer.ts`, `EffectsRenderer.ts`, `IsometricCameraController.ts` | `three`, Layer 2 |
| 5. **Physics** | `FluidSimulator.ts` | Pure TS + `WorldQueryService` / `FluidWorldAccessor` + `VoxelRegistry` |
| 6. **Entity Framework** | `EntityWorld.ts`, `EntitySpatialIndex.ts`, `EntitySystem.ts` | Pure TS + `EventBus` |
| 7. **Navigation** | `Pathfinder.ts` (`navigation`) | `WorldQueryService` / `EntityEnvironment` |
| 8. **Simulation Runtime** | `SimulationClock.ts` | Pure TS (Zero DOM / Three.js) |
| 9. **Persistence Framework** | `WorldStorage.ts`, `src/types/persistence.ts` | Pure TS + `VoxelRegistry` + `VoxelEditStore` + `SimulationClock` + `PluginManager` |
| 10. **Plugin System** | `src/engine/plugins/PluginManager.ts` | Core runtime interfaces (`EngineRuntime`, `EventBus`, `SystemScheduler`, `EntityWorld`) |
| 11. **Game Content Packs (Plugins)** | `src/plugins/*` + legacy gameplay modules (`civilization/`, `magic/`, `godmode/`, `entities/behaviors/`, `EntitySpecies.ts`, `EntityStats.ts`, `SpawnManager.ts`) | Engine SDK (`src/engine/`) |
| 12. **Studio & Applications** | **App A:** `src/App.tsx` + `src/studio/` (Fantasy Studio via `VoxelEngine`); **App B:** `src/apps/TerrainSandboxApp.tsx` (Terrain-Only via `EngineRuntime`) | Engine SDK + Plugins + React/Zustand |

---

## 2. Dependency Rules & Decoupling Graph

### Previous v0.2.1 Tight Couplings (Identified by Static Audit)
1. `VoxelEngine.ts` imported `FactionManager`, `SettlementManager`, `SpellSystem`, `GodPowers`, `CitizenBehavior`, and `THREE` directly.
2. `ChunkManager.ts` owned data, streaming, worker dispatch, LRU eviction, meshing coordination, `FluidSimulator`, and render callbacks in one 730-line class; `getVoxel()` returned `undefined` for unloaded chunks.
3. `EffectsRenderer.ts` imported `FactionManager` and `Settlement` directly alongside Three.js.
4. `src/types/persistence.ts` imported concrete fantasy manager types (`FactionManager`, `SettlementManager`, `SpawnManager`, `SpellSystem`).

### v0.3 Modular Target Dependency Graph

```text
  +-----------------------------+      +-----------------------------+
  |   Reference App A (Studio)  |      | Reference App B (Terrain)   |
  |  src/App.tsx + src/studio/  |      | src/apps/TerrainSandboxApp  |
  +--------------+--------------+      +--------------+--------------+
                 |                                    |
                 | enables FantasySandboxPack         | enables StandardMaterialsPlugin only
                 v                                    v
  +-----------------------------+      +-----------------------------+
  |     Game Plugins Pack       | ---> |     Public Engine SDK       |
  |  src/plugins/*              |      |  src/engine/index.ts        |
  +-----------------------------+      +--------------+--------------+
                                                      |
         +--------------------------------------------+--------------------------------------------+
         |                                            |                                            |
         v                                            v                                            v
+------------------+                        +-------------------+                        +------------------+
| EngineRuntime    | ---------------------> |  WorldDataStore   | <--------------------- |  ChunkManager /  |
| - EventBus       |                        |  WorldQueryService|                        |  Streaming / LRU |
| - SystemScheduler|                        |  VoxelEditStore   |                        +------------------+
| - PluginManager  |                        +---------+---------+                                  |
| - SimulationClock|                                  |                                            v
| - EntityWorld +  |                                  v                                  +------------------+
|   SpatialIndex   |                        +-------------------+                        |  RenderBackend   |
+------------------+                        |  WorldGenerator   |                        | - NullRender     |
                                            |  VoxelRegistry    |                        | - ThreeAdapter   |
                                            +-------------------+                        +------------------+
```

**Core Invariant:** `EngineRuntime`, `EventBus`, `SystemScheduler`, `PluginManager`, `EntityWorld`, `EntitySpatialIndex`, `WorldDataStore`, `WorldQueryService`, `ChunkDataStore`, `ChunkCache`, and `ContentRegistry` have **zero imports** of `civilization/`, `magic/`, `godmode/`, `DragonBehavior`, `react`, or `zustand`.

---

## 3. Coordinate System & Chunk Lifecycle (Preserved)

- **Grid:** Right-handed 3D integer voxel coordinates (`X` width, `Y` height `0..worldHeight-1`, `Z` length), centered on `X=0, Z=0`.
- **Negative coordinates:** `cx = Math.floor(wx / S)`, `lx = (((wx % S) + S) % S) || 0`, layout `lx + S * (lz + S * ly)`.
- **Chunk states:** `UNLOADED → QUEUED → GENERATING → GENERATED → MESHING → READY → RENDERED` with monotonic `epoch` cancellation.
