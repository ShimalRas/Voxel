import { describe, expect, it, vi } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { ChunkManager } from '../src/engine/chunks/ChunkManager';
import { createEngineRuntime } from '../src/engine/core/EngineRuntime';
import { WorkerPool } from '../src/engine/workers/WorkerPool';
import { defaultVoxelRegistry, VoxelRegistry } from '../src/engine/voxels/VoxelRegistry';
import { WorldDataStore } from '../src/engine/world/WorldDataStore';
import { WorldQueryService } from '../src/engine/world/WorldQueryService';
import { VoxelId } from '../src/types/voxel';

function createWorld() {
  const config = {
    ...createDefaultWorldConfig(), generationType: 'flat' as const,
    worldWidth: 64, worldLength: 64, worldHeight: 64, baseElevation: 16, seaLevel: 8,
    vegetationDensity: 0, caveDensity: 0, workerCount: 0,
  };
  const store = new WorldDataStore(config);
  return { config, store, query: new WorldQueryService(store) };
}

describe('Authoritative surface queries', () => {
  it('distinguishes generated/current terrain, vegetation, roofs and water after edits', () => {
    const { store, query } = createWorld();
    const original = query.getSurfaceHeight(0, 0).surfaceY!;
    expect(query.getSurfaceHeight(0, 0, 'generated-terrain').surfaceY).toBe(original);
    query.setVoxel(0, original, 0, VoxelId.Air);
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(original - 1);
    query.setVoxel(0, 23, 0, VoxelId.Stone);
    query.setVoxel(0, 30, 0, VoxelId.Planks);
    query.setVoxel(0, 35, 0, VoxelId.Leaves);
    query.setVoxel(0, 26, 0, VoxelId.Water);
    expect(query.getColumnSurfaces(0, 0).surfaces).toEqual({
      generatedTerrainY: original, terrainY: 23, roofY: 30, highestSolidY: 35, waterY: 26,
    });
    query.setVoxel(0, 35, 0, VoxelId.Air);
    expect(query.getSurfaceHeight(0, 0, 'highest-solid').surfaceY).toBe(30);
    query.setVoxel(0, 26, 0, VoxelId.Air);
    expect(query.getSurfaceHeight(0, 0, 'water').surfaceY).toBeNull();
    // Restore and clear use the same long-lived query instance.
    const saved = store.editStore.serialize();
    store.editStore.clear();
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(original);
    store.editStore.deserialize(saved);
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(23);
    store.reset({ ...store.getConfig(), baseElevation: 20 });
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(20);
  });

  it('finds multiple walkable floors, cave floors, head clearance and dry surfaces', () => {
    const { query } = createWorld();
    // Carve an underground tunnel and build an upper floor.
    query.applyTransaction([
      { wx: 0, wy: 6, wz: 0, voxelId: VoxelId.Stone },
      { wx: 0, wy: 7, wz: 0, voxelId: VoxelId.Air },
      { wx: 0, wy: 8, wz: 0, voxelId: VoxelId.Air },
      { wx: 0, wy: 25, wz: 0, voxelId: VoxelId.Planks },
    ]);
    expect(query.getWalkableSurfaces(0, 0).feetY).toEqual([7, 17, 26]);
    expect(query.getWalkableSurfaces(0, 0, { maxY: 10 }).feetY).toEqual([7]);
    expect(query.getWalkableSurfaces(0, 0, { bodyHeight: 3 }).feetY).toEqual([17, 26]);
    query.setVoxel(0, 7, 0, VoxelId.Water);
    expect(query.isWalkable(0, 7, 0).walkable).toBe(false);
    expect(query.getWalkableSurfaces(0, 0).feetY).toEqual([17, 26]);
    query.setVoxel(0, 27, 0, VoxelId.Stone);
    expect(query.isWalkable(0, 26, 0).walkable).toBe(false);
    expect(query.getWalkableSurfaces(0, 0).feetY).not.toContain(26);
    expect(() => query.getWalkableSurfaces(0, 0, { bodyHeight: Infinity })).toThrow();
  });

  it('invalidates only edited columns, including direct edit-store and transaction writes', () => {
    const { config, store, query } = createWorld();
    query.getSurfaceHeight(0, 0);
    query.getSurfaceHeight(1, 0);
    const read = vi.spyOn(store, 'readVoxel');
    query.getSurfaceHeight(0, 0);
    query.getSurfaceHeight(1, 0);
    expect(read).not.toHaveBeenCalled();
    store.editStore.setVoxel(0, 40, 0, VoxelId.Stone, config.chunkSize);
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(40);
    read.mockClear();
    query.getSurfaceHeight(1, 0);
    expect(read).not.toHaveBeenCalled();
    expect(query.applyTransaction([
      { wx: 0, wy: 41, wz: 0, voxelId: VoxelId.Stone },
      { wx: 1, wy: 42, wz: 0, voxelId: VoxelId.Stone },
    ]).committed).toBe(true);
    expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(41);
    expect(query.getSurfaceHeight(1, 0).surfaceY).toBe(42);
  });

  it('survives chunk generation, brush undo/redo, simulation edits, unloading and reset', () => {
    const { config, store, query } = createWorld();
    const workers = new WorkerPool(0);
    const chunks = new ChunkManager(config, workers, store.editStore, {}, store);
    try {
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(16);
      chunks.requestChunkSync(0, 0, 0);
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(16);
      expect(chunks.setVoxel(0, 24, 0, VoxelId.Stone)).toBe(true);
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(24);
      chunks.undo();
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(16);
      chunks.redo();
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(24);
      chunks.dataStore.clear();
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(24);
      chunks.setVoxelFromSimulation(0, 24, 0, VoxelId.Air);
      expect(query.getSurfaceHeight(0, 0).surfaceY).toBe(16);
      chunks.setVoxelFromSimulation(0, 30, 0, VoxelId.Water);
      expect(query.getSurfaceHeight(0, 0, 'water').surfaceY).toBe(30);
      chunks.resetWorld(config, true);
      expect(query.getSurfaceHeight(0, 0, 'water').surfaceY).toBeNull();
    } finally {
      workers.dispose();
    }
  });

  it('uses the runtime registry for collision, surfaces, region queries and material validation', () => {
    const { config } = createWorld();
    const registry = new VoxelRegistry();
    registry.register({ ...registry.get(VoxelId.Stone)!, id: 500, name: 'Test floor' }, 'test:floor');
    const runtime = createEngineRuntime({ config, voxelRegistry: registry });
    try {
      runtime.setVoxel(0, 40, 0, 500);
      expect(runtime.worldQuery.getSurfaceHeight(0, 0).surfaceY).toBe(40);
      expect(runtime.worldQuery.isOccupied(0, 40, 0).occupied).toBe(true);
      expect(runtime.worldQuery.isWalkable(0, 41, 0).walkable).toBe(true);
      expect(runtime.worldQuery.queryRegion(0, 40, 0, 0, 40, 0).solidCount).toBe(1);
      // Registry replacement also invalidates cached surfaces and walking data.
      registry.register({ ...registry.get(500)!, collision: 'none', solid: false }, 'test:floor');
      expect(runtime.worldQuery.getSurfaceHeight(0, 0).surfaceY).toBe(16);
      expect(runtime.worldQuery.isOccupied(0, 40, 0).occupied).toBe(false);
      expect(defaultVoxelRegistry.get(500)).toBeUndefined();
      for (const id of [65536, -1, NaN, 1.5, 501]) {
        expect(runtime.worldQuery.applyTransaction([
          { wx: 2, wy: 40, wz: 0, voxelId: VoxelId.Stone },
          { wx: 3, wy: 40, wz: 0, voxelId: id },
        ]).committed).toBe(false);
        expect(runtime.worldData.editStore.getVoxel(2, 40, 0, config.chunkSize)).toBeUndefined();
      }
    } finally {
      runtime.dispose();
    }
  });

  it('reports bounds explicitly and returns snapshots that cannot corrupt cached surfaces', () => {
    const { query } = createWorld();
    for (const x of [32, -33, NaN, Infinity]) {
      expect(query.getSurfaceHeight(x, 0)).toEqual({ status: 'out-of-bounds', surfaceY: null });
      expect(query.getWalkableSurfaces(x, 0)).toEqual({ status: 'out-of-bounds', feetY: [] });
    }
    const surfaces = query.getColumnSurfaces(-0.5, -0.5).surfaces!;
    surfaces.terrainY = 9999;
    expect(query.getSurfaceHeight(-1, -1).surfaceY).toBe(16);
    const walkable = query.getWalkableSurfaces(-1, -1);
    walkable.feetY.length = 0;
    expect(query.getWalkableSurfaces(-1, -1).feetY).toEqual([17]);
  });
});
