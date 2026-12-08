# World Data & Chunk Architecture (`v0.3`)

## Separation of Concerns

Rendering chunks and authoritative world state are cleanly decoupled:

1. **`WorldDataStore`** ([WorldDataStore.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/world/WorldDataStore.ts)): Authoritative truth combining deterministic procedural generation (`WorldGenerator.sampleBaseVoxel`), persistent sparse overrides (`VoxelEditStore`), and optional loaded chunk buffers (`ChunkDataStore`).
2. **`WorldQueryService`** ([WorldQueryService.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/world/WorldQueryService.ts)): Renderer-free API exposing:
   - `getVoxel(wx, wy, wz, allowProceduralFallback?)`
   - `setVoxel(wx, wy, wz, voxelId)`
   - `applyTransaction(writes)` (atomic bounds-checked batch writes)
   - `getSurfaceHeight(wx, wz)` & `getBiome(wx, wz)`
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
| `'procedural'` | Chunk is unloaded, and `WorldGenerator.sampleBaseVoxel` evaluated deterministic terrain cleanly without allocation. |
| `'pending'` | Caller set `allowProceduralFallback = false` and the chunk is unloaded/queued/generating (`voxelId: null`). |
| `'out-of-bounds'` | Coordinates lie outside `WorldBounds` (`voxelId: null`). |
