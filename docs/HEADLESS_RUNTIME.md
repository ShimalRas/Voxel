# Headless Runtime Execution (`v0.3`)

`EngineRuntime` runs in pure Node.js, Vitest, Web Workers, or server environments with zero Three.js rendering, WebGL context, React UI, or DOM dependencies.

---

## How It Works

Pass `renderBackend: new NullRenderBackend()` (the default when omitted) to `createEngineRuntime()`:

- `WorldDataStore` and `WorldQueryService` answer terrain/biome/walkability/region queries and persist voxel edits in `VoxelEditStore` without creating WebGL meshes or streaming render chunks.
- `SimulationClock`, `SystemScheduler`, `EngineEventBus`, `EntityWorld`, `EntitySpatialIndex`, and registered `EnginePlugin`s advance deterministically via `runtime.step(ticks)` or `runtime.advance(dtSeconds)`.
- `runtime.saveWorld()` exports a `SavedWorldRecordV3` JSON payload that loads cleanly into both another headless runtime AND Reference App A (graphical Fantasy Studio).

---

## Included Automated Example

See [headlessSimulation.ts](file:///c:/Users/shima/Videos/Voxel/src/examples/headlessSimulation.ts) (`runHeadlessSimulation()`), verified by [headless_modular.test.ts](file:///c:/Users/shima/Videos/Voxel/tests/headless_modular.test.ts) in both **terrain-only** mode (`StandardMaterialsPlugin`) and **full fantasy** mode (`createFantasySandboxPlugins()`).
