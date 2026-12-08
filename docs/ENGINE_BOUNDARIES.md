# Engine boundaries

Dependency direction: applications -> application services/content packs -> optional modules -> engine SDK -> infrastructure. Engine source must never import applications, UI stores, React or Zustand, including type-only imports.

| Layer | Current examples | Responsibility |
| --- | --- | --- |
| Infrastructure | EngineRuntime, EntityWorld, queries, clock, scheduler, events | Application-independent contracts |
| Optional implementations | Fluids; legacy ecology/construction/combat | Host/plugin-enabled simulation |
| Content | Species, races, blueprints, spells, named materials | Registered definitions and rules |
| Application services | FantasyApplication | Validated commands, detached snapshots, pack policy |
| Presentation | FantasyViewport, TerrainSandboxApp, Three renderer | Input, camera, selection, visualization |
| Compatibility | modules/ecology/LegacyEntityAdapter | Project plugin-owned models into generic components |

## Enforced today

[Architecture tests](../tests/architecture.test.ts) inspect imports/exports and literal dynamic imports/require. All engine files are checked for apps/studio/stores/React/Zustand imports. Transitive value-import graphs of EngineRuntime and the root SDK exclude Three.js, concrete renderers and Fantasy implementations. A Node test initializes independent zero-DOM runtimes and checks material definition isolation.

The old engine/core/VoxelEngine reverse export was removed. Import the facade from apps/fantasy, and graphical helpers from engine/rendering. These are source-entry migrations in unreleased work, not a published API guarantee.

## Transitional exceptions

- Domain files and Fantasy renderers remain physically under engine. Not every optional module entry or generic-to-domain type edge is checked yet.
- Persistence DTOs retain type-only Fantasy serializer imports, erased at runtime.
- SpawnManager owns Fantasy entities; the external compatibility adapter projects them into EntityWorld. Component schemas/persistence remain pending.
- Fluids, behavior sampling, workers, generation IDs and save validation retain default-registry assumptions.
- Plugins use some internal engine imports. Package exports and stable external SDK contracts remain future work.

A clean root graph does not establish complete subsystem isolation. Computed dynamic imports and worker URL dependencies are not comprehensively analyzed by this check.
