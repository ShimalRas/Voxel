# Voxel Engine architecture

Status: package v0.3.0, unreleased v0.3.1 work. Phase II consolidated runtime ownership at `33d3f97`; Phase III enforces the engine/application boundary. See [verification](TESTING.md) and [remaining gates](DEVELOPMENT_PLAN.md).

```text
Fantasy UI -> FantasyViewport -> FantasyApplication -> optional content plugins
Terrain UI -----------------------------------------> EngineRuntime
Headless host --------------------------------------> EngineRuntime
                                                      |
                        world data / queries / entities / scheduler / clock
                        plugins / events / persistence / RenderBackend
                                                      |
                               NullRenderBackend OR optional ThreeRenderAdapter
```

## Ownership and entries

- `src/engine/index.ts`: renderer-independent SDK. Its value-import graph excludes Three.js, React, Zustand and Fantasy implementations.
- `src/engine/rendering/index.ts`: optional graphical SDK (SceneRenderer, ThreeRenderAdapter, camera/raycast helpers).
- `src/apps/fantasy/index.ts`: application-owned compatibility entry exporting VoxelEngine/FantasyViewport and services.
- EngineRuntime owns one clock, scheduler, world/edit stores, chunk/worker services, entity world, plugin manager and render backend.
- FantasyViewport owns camera, input, selection, rendering and callbacks. Its RAF calls runtime.advance once; it owns no second simulation loop or gameplay managers.
- Plugins own gameplay models. Services validate commands and return detached snapshots; UI stores hold presentation state.

Default Fantasy policy retains 20 wildlife, a starter outpost and 20 Hz settlements. Tick order is fluids, settlements, wildlife, magic, then entity projection. The independent wildlife plugin's default remains 16.

## Transitional layers

Civilization, races, species, RPG stats, spells, god powers, legacy behaviors and Fantasy renderers still reside inside engine directories. Optional plugins/applications call them; the generic SDK value-import graph excludes them. This is logical isolation, not completed physical extraction.

The ecology adapter lives in `src/modules/ecology/LegacyEntityAdapter.ts`. SpawnManager models remain authoritative; EntityWorld holds their projection and spatial membership. [Entity ownership](ENTITY_LIFECYCLE.md) documents duplicated fields. Shared persistence types retain type-only legacy serializer imports; standard materials retain Fantasy-labelled entries.

ChunkManager coordinates storage, generation, meshing, streaming and rendering services. Authoritative queries work without resident render chunks. Coordinates use integer Y, centered X/Z, floor division for negative chunks, and local layout `x + S * (z + S * y)`. Epochs cancel stale worker results.

No dedicated technical Voxel Studio exists yet. Existing `src/studio` panels present Fantasy. See [Studio architecture](STUDIO_ARCHITECTURE.md).
