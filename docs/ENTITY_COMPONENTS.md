# Entity components and spatial indexing

EntityWorld stores entity records, component maps and an 8-voxel-cell X/Z spatial hash. It supports radius/box/nearest queries, component membership filters and kind/faction filtering. Components are optional per entity.

Built-in names are Transform, Velocity, Collider, Health, Movement, Navigation, Renderable, Inventory, Behaviour and Interaction. registerComponentType registers a name; setComponent also registers names. Only Transform currently has explicit value validation (finite x/y/z/yaw).

Transform writes update spatial membership and emit entity.moved. Removing Transform removes its spatial entry. Entity removal clears every component and emits entity.removed. clear uses that lifecycle and resets auto-ID allocation.

Entity records contain id, kind, tags and ownerId (null by default). Ownership is diagnostic metadata today; it does not enforce authorization or automatic cleanup.

## Legacy adapter

Import syncLegacyEntity from `src/modules/ecology/LegacyEntityAdapter.ts`; it is no longer an EntityWorld method. Wildlife projects Identity, Transform, Velocity, Health, Movement, Behaviour and Faction from plugin-owned WorldEntity models. Dead bodies keep render/model state but lose Transform until despawn. Species-specific movement assumptions remain in this adapter, outside generic EntityWorld.

Use [application services](APPLICATION_SERVICES.md) to command Fantasy entities. Projected components are overwritten, and some nested legacy values share references. [Ownership](ENTITY_LIFECYCLE.md) identifies authoritative writers.

A versioned namespaced [component registry](COMPONENT_REGISTRY.md) and arbitrary component persistence remain planned. Generic entities currently disappear on load. Spatial tests compare hundreds of records against brute force; benchmarks distinguish passive storage from AI capacity.
