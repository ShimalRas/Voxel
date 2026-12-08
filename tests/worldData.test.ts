import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { ChunkDataStore } from '../src/engine/chunks/ChunkDataStore';
import { WorldDataStore } from '../src/engine/world/WorldDataStore';
import { WorldQueryService } from '../src/engine/world/WorldQueryService';
import { VoxelEditStore } from '../src/engine/world/VoxelEditStore';
import { VoxelId } from '../src/types/voxel';

describe('WorldDataStore & WorldQueryService (Renderer-Independent)', () => {
  it('distinguishes available, procedural, pending, and out-of-bounds explicitly without silently returning Air', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldWidth = 128;
    cfg.worldLength = 128;
    cfg.worldHeight = 64;

    const dataStore = new WorldDataStore(cfg, new VoxelEditStore(), new ChunkDataStore());
    const query = new WorldQueryService(dataStore);

    // Out-of-bounds returns explicit out-of-bounds status and null voxelId
    const oob = query.getVoxel(9999, 20, 0);
    expect(oob.status).toBe('out-of-bounds');
    expect(oob.voxelId).toBeNull();

    // Pending without procedural fallback returns 'pending' (never coerces to Air!)
    const pending = query.getVoxel(10, 10, 10, false);
    expect(pending.status).toBe('pending');
    expect(pending.voxelId).toBeNull();

    // Procedural fallback reads deterministic base voxel without rendered chunks
    const surf = query.getSurfaceHeight(10, 10);
    expect(surf.status).toBe('available');
    expect(surf.surfaceY).not.toBeNull();

    const bedrockRead = query.getVoxel(10, 0, 10, true);
    expect(bedrockRead.status).toBe('procedural');
    expect(bedrockRead.voxelId).toBe(VoxelId.Bedrock);

    const biome = query.getBiome(10, 10);
    expect(biome.status).toBe('available');
    expect(biome.biome).not.toBeNull();
  });

  it('modifies unloaded regions persistently and enforces atomic transactions', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldWidth = 128;
    cfg.worldLength = 128;
    cfg.worldHeight = 64;
    const dataStore = new WorldDataStore(cfg);
    const query = new WorldQueryService(dataStore);

    // Modify unloaded region -> becomes 'available' from 'edit'
    const delta = query.setVoxel(24, 22, -16, VoxelId.Brick);
    expect(delta).not.toBeNull();
    expect(delta!.nextId).toBe(VoxelId.Brick);

    const readEdited = query.getVoxel(24, 22, -16, false);
    expect(readEdited.status).toBe('available');
    expect(readEdited.source).toBe('edit');
    expect(readEdited.voxelId).toBe(VoxelId.Brick);

    // Atomic transaction with an out-of-bounds coordinate must abort with ZERO partial writes
    const badTx = query.applyTransaction([
      { wx: 25, wy: 22, wz: -16, voxelId: VoxelId.IronOre },
      { wx: 9999, wy: 22, wz: -16, voxelId: VoxelId.Stone },
    ]);
    expect(badTx.committed).toBe(false);
    expect(badTx.appliedCount).toBe(0);
    expect(query.getVoxel(25, 22, -16, false).status).toBe('pending');

    // Valid atomic transaction succeeds & reflects in walkability + region summary
    const goodTx = query.applyTransaction([
      { wx: 30, wy: 19, wz: 30, voxelId: VoxelId.Stone },
      { wx: 30, wy: 20, wz: 30, voxelId: VoxelId.Air },
      { wx: 30, wy: 21, wz: 30, voxelId: VoxelId.Air },
    ]);
    expect(goodTx.committed).toBe(true);
    expect(query.isOccupied(30, 19, 30).occupied).toBe(true);
    expect(query.isWalkable(30, 20, 30).walkable).toBe(true);

    const region = query.queryRegion(30, 19, 30, 30, 21, 30);
    expect(region.totalVoxels).toBe(3);
    expect(region.solidCount).toBe(1);
    expect(region.airCount).toBe(2);
  });
});
