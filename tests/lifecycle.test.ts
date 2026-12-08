import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { ChunkManager } from '../src/engine/chunks/ChunkManager';
import { worldToChunkCoord } from '../src/engine/coordinates/Coordinates';
import { EntityRenderer } from '../src/engine/rendering/EntityRenderer';
import { hydrateEntityStats } from '../src/engine/entities/EntityStats';
import { WorkerPool } from '../src/engine/workers/WorkerPool';
import { VoxelEditStore } from '../src/engine/world/VoxelEditStore';
import { VoxelId } from '../src/types/voxel';

describe('Engine Lifecycle, Worker Cancellation, GPU Cache & Unloaded Sim Edits', () => {
  it('purges old-epoch jobs on WorkerPool.cancelEpoch & setWorkerCount(0)', () => {
    const pool = new WorkerPool(0);
    const cfg = createDefaultWorldConfig();

    // Submitting with mismatched epoch discards stale work safely
    let called = false;
    pool.cancelEpoch(2);
    pool.submit(
      {
        type: 'generate',
        epoch: 1, // stale epoch
        cx: 0,
        cy: 0,
        cz: 0,
        config: cfg,
      },
      () => {
        called = true;
      },
    );

    expect(called).toBe(false);
    expect(pool.getPendingCount()).toBe(0);
    expect(pool.getActiveCallbackCount()).toBe(0);

    pool.setWorkerCount(0);
    pool.dispose();
    expect(pool.getPendingCount()).toBe(0);
  });

  it('persists simulation edits in unloaded chunks and restores them when generated cleanly across resets', () => {
    const cfg = createDefaultWorldConfig();
    cfg.workerCount = 0;
    const pool = new WorkerPool(0);
    const editStore = new VoxelEditStore();
    const cm = new ChunkManager(cfg, pool, editStore);

    // Target a distant unloaded chunk
    const wx = 128;
    const wy = 45;
    const wz = 128;
    const S = cfg.chunkSize;
    const cx = worldToChunkCoord(wx, S);
    const cy = worldToChunkCoord(wy, S);
    const cz = worldToChunkCoord(wz, S);
    expect(cm.getChunk(cx, cy, cz)).toBeUndefined();

    // Write via setVoxelFromSimulation while chunk is unloaded
    const written = cm.setVoxelFromSimulation(wx, wy, wz, VoxelId.GlowCrystal);
    expect(written).toBe(true);
    expect(editStore.getVoxel(wx, wy, wz, S)).toBe(VoxelId.GlowCrystal);

    // Later stream/generate that chunk -> edit must automatically apply
    cm.requestChunkSync(cx, cy, cz);
    expect(cm.getVoxel(wx, wy, wz)).toBe(VoxelId.GlowCrystal);

    // Repeated resetWorld increments epoch cleanly and resets loaded chunks & fluid state
    const epoch1 = cm.getEpoch();
    cm.resetWorld(cfg, true);
    expect(cm.getEpoch()).toBe(epoch1 + 1);
    expect(cm.getLoadedChunkCount()).toBe(0);
    expect(editStore.getEditCount()).toBe(0);

    pool.dispose();
  });

  it('caches and deduplicates BoxGeometry instances in EntityRenderer across spawn/despawn cycles', () => {
    const renderer = new EntityRenderer();
    const baseCount = renderer.getCachedGeometryCount();

    const makeCitizen = (id: string, role: 'worker' | 'guard') => ({
      id,
      kind: 'human' as const,
      role,
      ...hydrateEntityStats({ id, kind: 'human', role }),
      factionId: 'f1',
      settlementId: 's1',
      stance: 'aggressive' as const,
      order: null,
      x: 0,
      y: 20,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      state: 'idle' as const,
      stateTimer: 1,
      hp: 100,
      maxHp: 100,
      mana: 40,
      maxMana: 40,
      energy: 1,
      breath: 1,
      grounded: true,
      fallStartY: 20,
      hurtTimer: 0,
      attackCooldown: 0,
      spellCooldown: 0,
      dead: false,
      deathTimer: 0,
      animPhase: 0,
      targetEntityId: null,
      carryResource: null,
      homeX: 0,
      homeZ: 0,
      lodTier: 'active' as const,
    });

    const selected = new Set<string>(['u1']);
    renderer.sync([makeCitizen('u1', 'worker')], 1, selected);
    const afterFirst = renderer.getCachedGeometryCount();
    expect(afterFirst).toBeGreaterThan(baseCount);

    // Spawning 20 more workers must NOT allocate any new BoxGeometries
    const many = Array.from({ length: 20 }, (_, i) => makeCitizen(`w-${i}`, 'worker'));
    renderer.sync(many, 1, selected);
    expect(renderer.getCachedGeometryCount()).toBe(afterFirst);

    // Rebuilding after despawn/clear must reuse the exact cached geometries
    renderer.clear();
    renderer.sync([makeCitizen('u2', 'worker')], 1, new Set());
    expect(renderer.getCachedGeometryCount()).toBe(afterFirst);

    renderer.dispose();
    expect(renderer.getCachedGeometryCount()).toBe(0);
  });
});
