# Authoritative world queries

`WorldGenerator.sampleBaseVoxel()` evaluates terrain, caves, hydrology and vegetation without generating a whole chunk. Point and chunk evaluation share geology/hydrology logic, vegetation shape stamps, ordering, trunk replacement and meadow rules. Column metadata (8,192 entries) and sparse vegetation plans (4,096 columns) use bounded LRU caches. Reset creates a new generator.

Point hydrology preserves the established Float32 temperature precision of generated chunks, including freezing thresholds. Sky chunks still evaluate intersecting vegetation so a canopy anchored on higher neighboring terrain is not dropped. Void/world-height clipping applies to vegetation. Four representative pre-change chunk hashes remain unchanged. Six-archetype tests cover whole chunks, negative coordinates, geology, caves and water; additional flora tests cover all vegetation materials and vertical/horizontal boundaries. Real browser worker-count and cross-platform determinism remain unverified.

## Surface API

`WorldQueryService.getSurfaceHeight(x, z, kind?)` returns `{ status, surfaceY }`. Heights identify **voxel coordinates**, not standing feet positions.

| Kind | Meaning |
| --- | --- |
| `generated-terrain` | Original procedural elevation, including the pre-cave height diagnostic |
| `terrain` (default) | Highest current collidable material excluding vegetation and building categories; includes placed terrain and mining |
| `highest-solid` | Highest current collidable voxel, including trees and construction |
| `roof` | Highest collidable material categorized as `building`; not a structural/blueprint roof classifier |
| `water` | Highest current liquid registered as `standard:water`, including edited water |

`getColumnSurfaces(x, z)` returns all five elevations. Missing categories have `null` heights. Out-of-bounds results are explicit.

`getWalkableSurfaces(x, z, { minY?, maxY?, bodyHeight? })` returns **standing feet Y** for every valid floor, including caves and upper stories. Floors must collide; body clearance must stay in bounds and contain registered, non-collidable, non-liquid voxels. Default body height is two. `isWalkable(x, feetY, z)` follows the same policy. Swimming/climbing/flying navigation remains future work.

## Invalidation and material policy

Surface and clearance caches hold at most 2,048 columns. A rebuild scans one column; repeated reads reuse results. Per-column edit revisions invalidate changed columns. Clear/deserialize increments a reset revision. Generator identity and material-registry revision also invalidate results. Brush, undo/redo, fluid, construction and unloaded simulation writes record sparse edits and invalidate the same cache.

Regeneration and save restore reset loaded chunks through `ChunkManager.resetWorld`. Do not replace a live edit store independently of attached chunk buffers. Directly mutating `Chunk.data` or returned material definitions bypasses supported mutation contracts.

World-data writes validate registered Uint16 material IDs. Transactions validate every coordinate and ID before applying changes. Queries, occupancy, walking and region summaries use the store's registry; `EngineRuntime` supplies its active registry. Runtime material remapping in saves and other consumers remain migration work.

Terrain classification uses material categories, not placement history: a stone building counts as terrain unless its material is categorized as a building. Water recognition uses `standard:water`; other liquid identities need an application query or future material-role API.
