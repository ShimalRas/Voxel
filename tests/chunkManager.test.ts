import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { ChunkManager } from '../src/engine/chunks/ChunkManager';
import { WorkerPool } from '../src/engine/workers/WorkerPool';
import { VoxelEditStore } from '../src/engine/world/VoxelEditStore';
import { VoxelId } from '../src/types/voxel';

describe('ChunkManager lifecycle, voxel edits, and bounded cache', () => {
  it('transitions chunks through lifecycle and updates neighbor dirty flags on boundary edit', () => {
    const cfg = createDefaultWorldConfig();
    cfg.workerCount = 0; // Synchronous fallback in Node tests
    cfg.chunkSize = 32;

    const pool = new WorkerPool(0);
    const editStore = new VoxelEditStore();
    const readyKeys: string[] = [];

    const cm = new ChunkManager(cfg, pool, editStore, {
      onChunkMeshReady: (chunk) => {
        readyKeys.push(chunk.key);
        cm.markChunkRendered(chunk.key);
      },
    });

    const c0 = cm.requestChunkSync(0, 1, 0);
    const c1 = cm.requestChunkSync(-1, 1, 0);

    expect(c0.state).toBe('RENDERED');
    expect(c1.state).toBe('RENDERED');
    expect(readyKeys).toContain('0,1,0');
    expect(readyKeys).toContain('-1,1,0');

    // Edit voxel at lx = 0 on chunk (0, 1, 0) boundary -> should dirty (-1, 1, 0)
    const edited = cm.setVoxel(0, 40, 0, VoxelId.Snow);
    expect(edited).toBe(true);
    expect(cm.getVoxel(0, 40, 0)).toBe(VoxelId.Snow);
    expect(c0.modified).toBe(true);
    expect(c0.dirty).toBe(true);
    expect(c1.dirty).toBe(true);
    expect(editStore.getEditCount()).toBe(1);

    // Persisted edits survive chunk reset when clearEdits=false
    const serialized = editStore.serialize();
    editStore.deserialize(serialized);
    cm.resetWorld(cfg, false);
    const reloaded = cm.requestChunkSync(0, 1, 0);
    expect(reloaded.modified).toBe(true);
    expect(cm.getVoxel(0, 40, 0)).toBe(VoxelId.Snow);

    pool.dispose();
  });

  it('evicts distant chunks to stay within maxLoadedChunks budget', () => {
    const cfg = createDefaultWorldConfig();
    cfg.workerCount = 0;
    cfg.renderDistance = 1;
    cfg.chunkGenerationBudget = 16;
    cfg.maxLoadedChunks = 64;

    const pool = new WorkerPool(0);
    const unloaded: string[] = [];
    const cm = new ChunkManager(cfg, pool, new VoxelEditStore(), {
      onChunkUnloaded: (k) => unloaded.push(k),
    });

    // Stream around origin, then jump far away
    cm.update(0, 0);
    expect(cm.getLoadedChunkCount()).toBeGreaterThan(0);

    cm.update(220, 220);
    expect(unloaded.length).toBeGreaterThan(0);
    expect(cm.getLoadedChunkCount()).toBeLessThanOrEqual(cfg.maxLoadedChunks);

    pool.dispose();
  });

  it('supports spherical brush edits, undo/redo, and skips remeshing on wireframe overlay toggle', () => {
    const cfg = createDefaultWorldConfig();
    cfg.workerCount = 0;
    cfg.chunkSize = 32;

    const pool = new WorkerPool(0);
    const cm = new ChunkManager(cfg, pool, new VoxelEditStore());
    const chunk = cm.requestChunkSync(0, 1, 0);
    cm.markChunkRendered(chunk.key);

    // Toggling renderer-only overlay modes should not dirty chunks
    cm.setVisualizationMode('wireframe');
    expect(chunk.dirty).toBe(false);
    cm.setVisualizationMode('chunk-boundaries');
    expect(chunk.dirty).toBe(false);

    // Switching to temperature color mode MUST dirty non-empty chunks
    cm.setVisualizationMode('temperature');
    expect(chunk.dirty).toBe(true);
    chunk.dirty = false;

    const prevCenter = cm.getVoxel(10, 50, 10)!;
    const changed = cm.applyBrush(10, 50, 10, 1, VoxelId.DarkStone, true);
    expect(changed).toBeGreaterThan(1);
    expect(cm.getVoxel(10, 50, 10)).toBe(VoxelId.DarkStone);
    expect(cm.canUndo()).toBe(true);
    expect(cm.canRedo()).toBe(false);

    expect(cm.undo()).toBe(true);
    expect(cm.getVoxel(10, 50, 10)).toBe(prevCenter);
    expect(cm.canUndo()).toBe(false);
    expect(cm.canRedo()).toBe(true);

    expect(cm.redo()).toBe(true);
    expect(cm.getVoxel(10, 50, 10)).toBe(VoxelId.DarkStone);

    // Paint and Flatten sculpting tools
    const painted = cm.applyPaint(10, 50, 10, 1, VoxelId.Terracotta);
    expect(painted).toBeGreaterThan(0);
    expect(cm.getVoxel(10, 50, 10)).toBe(VoxelId.Terracotta);

    const flattened = cm.applyFlatten(10, 48, 10, 0, VoxelId.Dirt);
    expect(flattened).toBeGreaterThan(0);
    expect(cm.getVoxel(10, 49, 10)).toBe(VoxelId.Air);

    pool.dispose();
  });
});
