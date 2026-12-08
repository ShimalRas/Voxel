# Voxel Engine Public SDK (`src/engine/index.ts`) — v0.3.0

Applications and game plugins import core engine capabilities from [index.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/index.ts) without reaching into private subsystem implementation files.

---

## Quick Start (Creating an Independent Application)

```ts
import { createDefaultWorldConfig } from './config/defaults';
import {
  createEngineRuntime,
  NullRenderBackend,
  ThreeRenderAdapter,
  SceneRenderer,
  VoxelId,
} from './engine';
import { StandardMaterialsPlugin } from './plugins/StandardMaterialsPlugin';

const config = createDefaultWorldConfig();

// Browser graphical application: new ThreeRenderAdapter(new SceneRenderer(container, config))
// Headless simulation / server / CLI: new NullRenderBackend()
const runtime = createEngineRuntime({
  config,
  renderBackend: new NullRenderBackend(),
  plugins: [new StandardMaterialsPlugin()],
});

runtime.setVoxel(0, 40, 0, VoxelId.Brick);
runtime.step(20);
const snapshot = runtime.saveWorld();
runtime.dispose();
```

---

## Core SDK Exports

| Category | Symbols | Stability |
|---|---|---|
| **Runtime & Clock** | `EngineRuntime`, `createEngineRuntime`, `SimulationClock`, `EngineEventBus`, `SystemScheduler` | Stable (`v0.3`) |
| **World Data** | `WorldDataStore`, `WorldQueryService`, `VoxelEditStore`, `validateWorldConfig` | Stable (`v0.3`) |
| **Chunk Subsystems** | `ChunkManager`, `ChunkDataStore`, `ChunkCache`, `ChunkGenerationService`, `ChunkMeshService`, `ChunkStreamingManager`, `ChunkRenderManager`, `Chunk` | Stable (`v0.3`) |
| **Plugins & Registries** | `PluginManager`, `EnginePlugin`, `EnginePluginContext`, `ContentRegistry`, `EngineRegistries`, `VoxelRegistry`, `defaultVoxelRegistry` | Stable (`v0.3`) |
| **Entity & Spatial** | `EntityWorld`, `EntitySpatialIndex`, core component types | Stable (`v0.3`) |
| **Physics & Gen** | `FluidSimulator`, `WorldGenerator`, coordinate helpers (`worldToChunkCoord`, `getWorldBounds`, etc.) | Stable (`v0.3`) |
| **Persistence** | `validateAndMigrateModularRecord`, `migrateV2ToV3`, `convertV3ToV2Bridge`, `serializeModularWorldExportJson`, `parseAndValidateModularWorldJson`, v1/v2 helpers | Stable (`v0.3`) |
| **Rendering** | `RenderBackend`, `NullRenderBackend`, `ThreeRenderAdapter`, `SceneRenderer`, `IsometricCameraController`, `VoxelRaycaster` | Stable (`v0.3`) |
| **Legacy Studio Facade** | `VoxelEngine` (Reference App A studio facade) | Transitional |

---

## Ownership & Lifecycle Rules

1. **Initialization:** Construct `EngineRuntime` with desired plugins (or call `runtime.registerPlugin(...)`) and call `runtime.initialize()` (automatically called by `createEngineRuntime`).
2. **Tick Execution:** Advance simulation explicitly via `runtime.step(ticks)` (headless) or `runtime.advance(frameDtSeconds)` (real-time loop).
3. **Renderer Binding:** `EngineRuntime` never owns DOM listeners. Browser applications attach `ThreeRenderAdapter` and `IsometricCameraController`, calling `runtime.streamAround(wx, wz)` and `runtime.renderBackend.render(camera)`.
4. **Disposal:** Always invoke `runtime.dispose()` when unmounting an app or switching sandboxes. It calls `onWorldDisposed`, disposes all plugins in reverse dependency order, clears `EventBus` listeners and `SystemScheduler` systems, terminates Web Workers, and disposes the active `RenderBackend`.
