# World Data & Chunk Architecture (`v0.3`)

Updated for the v0.3.1 increment: Fantasy's chunk manager now attaches to `WorldDataStore`, and its simulation reads use authoritative fallback. Surface queries include current/generated terrain, solids, building-material roofs, water and multiple walking floors. See [current query semantics, cache bounds and invalidation](AUTHORITATIVE_QUERIES.md). Full runtime consolidation remains pending.

## Separation of Concerns

Rendering chunks and authoritative world state are cleanly decoupled:

1. **`WorldDataStore`** ([WorldDataStore.ts](../src/engine/world/WorldDataStore.ts)): Authoritative truth combining deterministic procedural generation (`WorldGenerator.sampleBaseVoxel`), persistent sparse overrides (`VoxelEditStore`), and optional loaded chunk buffers (`ChunkDataStore`).
2. **`WorldQueryService`** ([WorldQueryService.ts](../src/engine/world/WorldQueryService.ts)): Renderer-free API exposing:
   - `getVoxel(wx, wy, wz, allowProceduralFallback?)`
   - `setVoxel(wx, wy, wz, voxelId)`
   - `applyTransaction(writes)` (atomic bounds- and material-validated writes)
   - `getSurfaceHeight(wx, wz, kind?)`, `getColumnSurfaces`, `getWalkableSurfaces` & `getBiome(wx, wz)`
   - `isOccupied(wx, wy, wz)` & `isWalkable(wx, wy, wz)`
   - `queryRegion(minX, minY, minZ, maxX, maxY, maxZ)`
3. **Chunk Subsystems** (`src/engine/chunks/`):
   - `ChunkDataStore`: holds in-memory `Chunk` buffers and neighbor dirtying.
   - `ChunkCache`: distance unloading and LRU eviction within `maxLoadedChunks`.
   - `ChunkGenerationService`: dispatches worker `generate` jobs with epoch tokens.
   - `ChunkMeshService`: extracts `S×S` neighbor boundary slabs and dispatches `mesh` jobs.
   - `ChunkStreamingManager`: computes camera-prioritized missing/dirty chunk budgets.
   - `ChunkRenderManager`: forwards mesh uploads/removals to `RenderBackend`.

---

## Explicit Query States (No Silent Coercion to Air)

| `VoxelReadStatus` | Meaning |
|---|---|
| `'available'` | Value read directly from persistent `VoxelEditStore` (`source: 'edit'`) or a generated loaded chunk (`source: 'chunk'`). |
| `'procedural'` | Chunk is unloaded, and `WorldGenerator.sampleBaseVoxel` evaluated terrain and vegetation without allocating a dense chunk. |
| `'pending'` | Caller set `allowProceduralFallback = false` and the chunk is unloaded/queued/generating (`voxelId: null`). |
| `'out-of-bounds'` | Coordinates lie outside `WorldBounds` (`voxelId: null`). |
