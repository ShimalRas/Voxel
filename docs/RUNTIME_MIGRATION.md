# v0.3.1 runtime migration strategy

Status: incremental migration started; single-runtime release gate remains open.

## Problem and compatibility requirements

Fantasy Studio constructs `VoxelEngine`; Terrain Sandbox and headless examples construct `EngineRuntime`. The former owns its own clock, spawner, factions, settlements, spells and v2 persistence. Registering Fantasy plugins alongside those managers would simulate the same systems twice.

The facade also owns camera controls, raycasting, eight tools, brush undo/redo, squad commands, stance/build/faction actions, unit inspection/rename/follow/despawn, visual effects, screenshots, regeneration, visibility handling and diagnostics. Those controls must survive migration.

## Coherent increments

1. **World foundation (implemented in this increment).** Make point and chunk generation agree, add authoritative surface queries and column invalidation, inject the active query registry, and attach Fantasy's chunk manager to `WorldDataStore`. Fantasy simulation reads now use authoritative data outside rendered chunks. The facade uses the store's generator instead of owning a second generator.
2. **Public Fantasy application services.** Define typed commands and read-only snapshots for spawning, selection, settlements, diplomacy, spells, effects and god powers. Construct the pack in the application layer. Keep concrete managers behind plugin services; do not expose facade internals as SDK contracts.
3. **Simulation policy parity.** Reconcile differences before switching ownership: the facade seeds 20 wildlife while the plugin seeds 16; the facade steps settlements before wildlife at 20 Hz while the plugin steps them at 5 Hz in the gameplay phase after movement. Preserve or explicitly document intended policy. Add seeded construction, combat, night-rest and resource-conservation scenarios.
4. **Runtime ownership switch.** Construct one `EngineRuntime` with the Fantasy pack and `ThreeRenderAdapter`. Forward facade commands to services. Use runtime-owned world data, edits, chunks, workers, entities and clock. Delete duplicate stepping only when scenario tests pass. Keep the facade as a presentation/compatibility adapter.
5. **Modular graphical persistence.** Route IndexedDB, import/export, Save As and autosave through v3 storage. Load v1/v2 through one migration pipeline. Preserve unknown plugin data without the lossy v3-to-v2 bridge. Include generic entity components, material remapping, build reservations, fluids, spells, random streams and clock state.
6. **Shared time, spatial and lifecycle foundations.** Supply time through the context; reconcile calendar/daylight. Synchronize creation, movement, death, transform removal and despawn with one entity owner. Reset scheduler accumulators on create/load, validate dependencies/budgets, and report actual effective speed. Verify disposal and regeneration in the browser.

## Acceptance gates

- Both graphical applications and headless mode construct the same runtime, with one authoritative owner per subsystem.
- Existing controls and content pass the [parity checklist](FEATURE_PARITY.md), including real WebGL smoke tests.
- World voxel answers agree before/after generation, under different generation orders and worker counts. Current tests verify point/chunk agreement and synchronous worker lifecycle; real browser worker-count comparison remains pending.
- Graphical-to-headless and headless-to-graphical v1/v2/v3 integration tests retain inhabitants, buildings, edits, resources, time, fluids, magic and construction progress. Null-render tests alone do not establish graphical parity.
- Registry IDs round-trip by namespace, including unavailable plugins; unknown state survives another save.
- Regeneration, repeated load, plugin unload and disposal leave no stale entities, listeners, callbacks or GPU resources.

Unloaded authoritative queries add real work to the legacy Fantasy simulation; bounded caches limit that cost but realistic agent/browser benchmarks remain needed. Surface queries scan one column after invalidation, so edited tall worlds need profiling. Terrain classification uses material categories: a stone structure counts as terrain unless its material identifies it as a building. Roof queries identify the highest collidable building material, not blueprint topology.

Do not claim v0.3.1 complete or remove the legacy facade until these gates pass. Package fragmentation and new simulation features are deferred.
