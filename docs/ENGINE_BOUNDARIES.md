# Engine boundaries

Applications consume the public SDK and optional plugins. Plugins consume public engine contracts. Engine modules depend on appropriate lower-level modules and must not require an application, React, Zustand or fantasy content.

World data, entities, the simulation clock and persistence own authoritative state. Render backends visualize snapshots and edits; camera streaming controls render resources. UI stores hold presentation and selection state and submit commands to the runtime.

| Layer | Examples | Rules |
| --- | --- | --- |
| Engine capability | Queries, components, scheduling, generic damage or fields | Application-independent contracts; works headlessly |
| Domain module | Ecology, population, construction, economy | Optional reusable simulation systems |
| Content | Species, materials, blueprints, spells | Namespaced definitions registered by plugins |
| Application rules | Starter outpost, divine powers, scenario objectives | Application/plugin policy |
| Presentation | Three.js, camera, inspectors, toolbars | No separate authoritative simulation |

## Current exceptions

These are migration work, not approved permanent boundaries:

- `VoxelEngine` still owns Fantasy simulation orchestration and v2 save export. It now shares the authoritative world-data implementation with `EngineRuntime`.
- Fantasy implementations remain under `src/engine/civilization`, `magic`, `godmode` and parts of `entities`. Plugins wrap them but still import internal modules.
- The SDK barrel exports graphical and legacy classes. Pure headless consumers should import `EngineRuntime` directly until entry points are split.
- Shared persistence types reference concrete fantasy serializers. The v3 runtime serializes plugin payloads but does not yet persist arbitrary `EntityWorld` components.
- Fluid simulation, behavior ground sampling, persistence validation and worker meshing still have global registry dependencies. Query and write validation now use the active runtime registry.

Enforce logical boundaries before moving every file into packages. Use services and explicit dependencies instead of private state access or circular imports. See [runtime migration](RUNTIME_MIGRATION.md).
