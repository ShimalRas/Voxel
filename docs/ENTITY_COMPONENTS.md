# Entity Framework & Spatial Indexing (`v0.3`)

## Architecture

- **`EntitySpatialIndex`** ([EntitySpatialIndex.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/entities/EntitySpatialIndex.ts)): Cell-bucketed 2D spatial hash (`cellSize = 8` voxels default) tracking entity `(x, y, z)` coordinates for fast `queryRadius`, `queryBox`, and `findNearest` lookups without O(N) full-registry scans.
- **`EntityWorld`** ([EntityWorld.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/entities/EntityWorld.ts)): Manages stable entity IDs, typed component stores, component membership queries, `EntitySpatialIndex` updates, and `EngineEventBus` lifecycle emissions (`entity.created`, `entity.removed`, `entity.moved`).

---

## Reusable Core Components

| Component | Fields |
|---|---|
| `Transform` | `x, y, z, yaw` (updates `EntitySpatialIndex` automatically) |
| `Velocity` | `vx, vy, vz` |
| `Collider` | `radius, height, solid` |
| `Health` | `hp, maxHp, dead` |
| `Movement` | `baseSpeed, swims, amphibious, grounded` |
| `Navigation` | `targetX, targetZ, waypoints` |
| `Renderable` | `kind, scale, visible` |
| `Inventory` | `items: Record<string, number>` |
| `Behaviour` | `state, timer, order` |
| `Interaction` | `selectable, interactRadius` |

Plugins can register game-specific components at startup via `ctx.entities.registerComponentType('Mana')` (e.g., `RpgProgressionPlugin` registers `Attributes`, `Mana`, `Skills`, `Spellbook`, `Faction`).

---

## Legacy Adapter (`syncLegacyEntity`)

Existing `WorldEntity` objects managed by `SpawnManager` remain 100% functional while synchronizing live positions, vitals, movement, and faction tags into `EntityWorld.syncLegacyEntity(entity)` every tick inside `WildlifeEcologyPlugin`.
