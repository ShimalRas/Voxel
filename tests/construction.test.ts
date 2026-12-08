import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { FactionManager } from '../src/engine/civilization/FactionManager';
import { SettlementManager } from '../src/engine/civilization/SettlementManager';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import { SpawnManager } from '../src/engine/entities/SpawnManager';
import { VoxelId } from '../src/types/voxel';

function createCustomSurfaceWorld(
  surfaceFn: (wx: number, wz: number) => number,
  seaLevel = 10,
) {
  const cfg = createDefaultWorldConfig();
  cfg.worldWidth = 128;
  cfg.worldLength = 128;
  cfg.worldHeight = 64;
  const bounds = getWorldBounds(cfg);
  const overrides = new Map<string, number>();

  return {
    getVoxel: (wx: number, wy: number, wz: number): number => {
      const explicit = overrides.get(`${wx},${wy},${wz}`);
      if (explicit !== undefined) return explicit;
      const surf = surfaceFn(wx, wz);
      if (wy <= 0) return VoxelId.Bedrock;
      if (wy <= surf) return VoxelId.Grass;
      if (wy <= seaLevel) return VoxelId.Water;
      return VoxelId.Air;
    },
    setVoxelFromSimulation: (wx: number, wy: number, wz: number, id: number): boolean => {
      overrides.set(`${wx},${wy},${wz}`, id);
      return true;
    },
    sampleSurfaceY: surfaceFn,
    getSeaLevel: () => seaLevel,
    getBounds: () => bounds,
  };
}

describe('Construction Validation & Resource Accounting', () => {
  it('rejects underwater, steep-slope, out-of-bounds, and overlapping sites without losing any resources', () => {
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('construct-invalid');
    const faction = fm.createFaction('human');
    const world = createCustomSurfaceWorld((wx, wz) => {
      // Underwater east basin
      if (wx >= 18) return 6;
      // Steep cliff north ridge
      if (wz <= -15) return 28;
      return 16;
    }, 10);

    const settlement = sm.foundSettlement(faction.id, 'human', 0, 17, 0, world, spawner);
    const initialWood = faction.stockpile.wood;
    const initialStone = faction.stockpile.stone;

    // 1. Underwater site
    const waterTry = sm.queueValidatedBuilding(settlement.id, 'cottage', 20, 16, 0, world, fm);
    expect(waterTry.job).toBeNull();
    expect(waterTry.reason).toMatch(/underwater|sea level/i);

    // 2. Steep cliff boundary
    const slopeTry = sm.queueValidatedBuilding(settlement.id, 'cottage', 0, 16, -15, world, fm);
    expect(slopeTry.job).toBeNull();
    expect(slopeTry.reason).toMatch(/slope|cliff/i);

    // 3. Out of world bounds
    const oobTry = sm.queueValidatedBuilding(settlement.id, 'cottage', 63, 16, 0, world, fm);
    expect(oobTry.job).toBeNull();
    expect(oobTry.reason).toMatch(/boundaries/i);

    // 4. Overlapping existing starter Town Hall around (0, 0)
    const overlapTry = sm.queueValidatedBuilding(settlement.id, 'cottage', 1, 16, 1, world, fm);
    expect(overlapTry.job).toBeNull();
    expect(overlapTry.reason).toMatch(/overlaps/i);

    // Zero resources were consumed or reserved!
    expect(faction.stockpile.wood).toBe(initialWood);
    expect(faction.stockpile.stone).toBe(initialStone);
    expect(faction.reserved.wood).toBe(0);
    expect(faction.reserved.stone).toBe(0);
  });

  it('atomically reserves resources, prevents double-spending, consumes proportionally, and refunds unused reservations on cancellation', () => {
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('construct-refund');
    const faction = fm.createFaction('dwarf');
    // Set tight stockpile: 12 wood, 10 stone (enough for 1 cottage [8w, 4s], leaving [4w, 6s] so watchtower [6w, 10s] fails)
    faction.stockpile = { wood: 12, stone: 10, ore: 2, crystal: 1 };
    const world = createCustomSurfaceWorld(() => 16, 10);

    const settlement = sm.foundSettlement(faction.id, 'dwarf', 0, 17, 0, world, spawner);

    // Reserve cottage [wood: 8, stone: 4] at open site (-12, 16, -12)
    const res = sm.queueValidatedBuilding(settlement.id, 'cottage', -12, 16, -12, world, fm);
    expect(res.job).not.toBeNull();
    const job = res.job!;

    // Stockpile stays intact until placed, reserved holds [8, 4], available is [4, 6]
    expect(faction.stockpile.wood).toBe(12);
    expect(faction.stockpile.stone).toBe(10);
    expect(faction.reserved.wood).toBe(8);
    expect(faction.reserved.stone).toBe(4);
    expect(fm.getAvailableStockpile(faction.id).wood).toBe(4);

    // Prevent double-spending reserved resources by a second building (watchtower costs 6w, 10s)
    const secondTry = sm.queueValidatedBuilding(settlement.id, 'watchtower', -12, 16, 12, world, fm);
    expect(secondTry.job).toBeNull();
    expect(secondTry.reason).toMatch(/insufficient/i);

    // Place ~50% of blueprint blocks -> consumes half of reserved cost [4w, 2s]
    job.placedCount = Math.floor(job.blocks.length / 2);
    sm.recordJobProgress(settlement.id, job.id, fm);
    expect(faction.stockpile.wood).toBe(8);
    expect(faction.stockpile.stone).toBe(8);
    expect(faction.reserved.wood).toBe(4);
    expect(faction.reserved.stone).toBe(2);

    // Assign a worker and cancel mid-construction -> remaining [4w, 2s] reservation refunds cleanly and site frees up!
    const worker = spawner.registry.getAll().find((e) => e.role === 'worker')!;
    worker.order = { type: 'build', settlementId: settlement.id, jobId: job.id };

    const cancelled = sm.cancelBuildingJob(settlement.id, job.id, fm, spawner);
    expect(cancelled).toBe(true);
    expect(worker.order).toBeNull();
    expect(faction.reserved.wood).toBe(0);
    expect(faction.reserved.stone).toBe(0);
    expect(fm.getAvailableStockpile(faction.id).wood).toBe(8);
    expect(fm.getAvailableStockpile(faction.id).stone).toBe(8);

    // Site is now free again for shrine (costs 4w, 8s)
    const reuseSite = sm.queueValidatedBuilding(settlement.id, 'shrine', -12, 16, -12, world, fm);
    expect(reuseSite.job).not.toBeNull();
  });

  it('completes construction, finalizes 100% reserved cost consumption, and locks footprint as completed', () => {
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('construct-complete');
    const faction = fm.createFaction('elf');
    faction.stockpile = { wood: 20, stone: 20, ore: 0, crystal: 0 };
    const world = createCustomSurfaceWorld(() => 16, 10);

    const settlement = sm.foundSettlement(faction.id, 'elf', 0, 17, 0, world, spawner);
    const res = sm.queueValidatedBuilding(settlement.id, 'shrine', 14, 16, 14, world, fm);
    expect(res.job).not.toBeNull();
    const job = res.job!;

    // Complete job
    job.placedCount = job.blocks.length;
    sm.step(0.1, world, fm, spawner);

    expect(faction.stockpile.wood).toBe(16); // 20 - 4
    expect(faction.stockpile.stone).toBe(12); // 20 - 8
    expect(faction.reserved.wood).toBe(0);
    expect(faction.reserved.stone).toBe(0);
    expect(settlement.completedBuildings).toBe(1);
    expect(sm.getSite(job.siteId)?.status).toBe('completed');
  });
});
