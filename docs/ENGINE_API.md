# Engine SDK and application entries

Package version remains 0.3.0. These source entry changes are unreleased; the SDK is under active development.

```ts
import { createEngineRuntime, NullRenderBackend, VoxelId } from './engine';
import { createDefaultWorldConfig } from './config/defaults';
import { StandardMaterialsPlugin } from './plugins/StandardMaterialsPlugin';

const runtime = createEngineRuntime({
  config: createDefaultWorldConfig(),
  renderBackend: new NullRenderBackend(), // default
  plugins: [new StandardMaterialsPlugin()],
});
runtime.setVoxel(0, 40, 0, VoxelId.Brick);
runtime.step(20);
const checkpoint = runtime.saveWorld(); // modular v3
runtime.dispose();
```

| Capability | Entry |
| --- | --- |
| Runtime, clock, events, scheduling, world/chunk data, generation, registries, entities, physics, persistence, RenderBackend/NullRenderBackend | src/engine |
| SceneRenderer, ThreeRenderAdapter, camera and raycaster | src/engine/rendering |
| VoxelEngine compatibility facade, FantasyViewport, factory and services | src/apps/fantasy |
| Legacy entity projection | src/modules/ecology/LegacyEntityAdapter |

engine/core/VoxelEngine was removed. ThreeRenderAdapter is no longer in RenderBackend.ts or the root SDK. Existing consumers have been migrated.

createEngineRuntime initializes plugins; direct EngineRuntime construction requires initialize. Call advance(frameSeconds) in a host loop or step(ticks) explicitly, then dispose on unmount. Runtime disposes the backend; applications own input listeners and cameras.

WorldQueryService provides current/generated terrain, solids, roof-material, water and multi-floor walking queries. Default getSurfaceHeight means current terrain. Heights are voxel Y; walkable results describe standing feet one above floors. See [query semantics](AUTHORITATIVE_QUERIES.md).

Runtime registries are independent by default. Explicit injection can share one intentionally. Use register to replace frozen definitions and advance cache revision. Complete custom numeric-ID generation/worker/persistence support and generic component save/restore remain open gates.

Use [Fantasy services](APPLICATION_SERVICES.md) for gameplay commands.
