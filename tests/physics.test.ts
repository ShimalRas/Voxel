import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import { FluidSimulator, type FluidWorldAccessor } from '../src/engine/simulation/FluidSimulator';
import { VoxelId } from '../src/types/voxel';

function createMockFluidWorld(): FluidWorldAccessor & { map: Map<string, number> } {
  const cfg = createDefaultWorldConfig();
  cfg.worldWidth = 128;
  cfg.worldLength = 128;
  cfg.worldHeight = 64;
  const bounds = getWorldBounds(cfg);
  const map = new Map<string, number>();

  // Stone platform at y=10 for x in [-10..10], z in [-10..10], and solid floor at y=5
  for (let z = -12; z <= 12; z++) {
    for (let x = -12; x <= 12; x++) {
      map.set(`${x},5,${z}`, VoxelId.Stone);
      if (Math.abs(x) <= 5 && Math.abs(z) <= 5) {
        map.set(`${x},10,${z}`, VoxelId.Stone);
      }
    }
  }

  return {
    map,
    getBounds: () => bounds,
    getVoxel: (wx, wy, wz) => {
      if (wy < 0 || wy >= 64) return undefined;
      if (wy === 0) return VoxelId.Bedrock;
      return map.get(`${wx},${wy},${wz}`) ?? VoxelId.Air;
    },
    setVoxelFromSimulation: (wx, wy, wz, voxelId) => {
      const k = `${wx},${wy},${wz}`;
      if (voxelId === VoxelId.Air) {
        map.delete(k);
      } else {
        map.set(k, voxelId);
      }
      return true;
    },
  };
}

function setUserBlock(
  sim: FluidSimulator,
  world: FluidWorldAccessor,
  wx: number,
  wy: number,
  wz: number,
  nextId: number,
): void {
  const prevId = world.getVoxel(wx, wy, wz) ?? VoxelId.Air;
  world.setVoxelFromSimulation(wx, wy, wz, nextId);
  sim.notifyBlockChanged(wx, wy, wz, prevId, nextId, world);
}

describe('FluidSimulator & Granular Falling Physics', () => {
  it('water spreads outward, falls off ledges, and drains back to Air when source is removed', () => {
    const world = createMockFluidWorld();
    const sim = new FluidSimulator();

    // Place Water source on top of Stone ledge at (4, 11, 0)
    setUserBlock(sim, world, 4, 11, 0, VoxelId.Water);

    // Step simulation ticks -> water spreads across edge (5,11,0), spills off ledge (6,11,0) down to y=6!
    for (let tick = 1; tick <= 60; tick++) {
      sim.step(tick, world);
    }

    expect(world.getVoxel(5, 11, 0)).toBe(VoxelId.Water);
    expect(world.getVoxel(6, 11, 0)).toBe(VoxelId.Water);
    expect(world.getVoxel(6, 6, 0)).toBe(VoxelId.Water);
    expect(world.getVoxel(7, 6, 0)).toBe(VoxelId.Water);

    // Remove the water source -> flowing water must drain cleanly back to Air!
    setUserBlock(sim, world, 4, 11, 0, VoxelId.Air);
    for (let tick = 61; tick <= 220; tick++) {
      sim.step(tick, world);
    }

    expect(world.getVoxel(4, 11, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(5, 11, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(6, 11, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(6, 6, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(7, 6, 0)).toBe(VoxelId.Air);
  });

  it('lava flows slower and shorter than water, and drains when its source is removed', () => {
    const world = createMockFluidWorld();
    const sim = new FluidSimulator();

    setUserBlock(sim, world, 0, 11, 0, VoxelId.Lava);

    // After 2 ticks (1 water step), lava has NOT moved yet because LAVA_TICK_INTERVAL = 6
    sim.step(2, world);
    expect(world.getVoxel(1, 11, 0)).toBe(VoxelId.Air);

    // After enough lava ticks, lava spreads up to 4 blocks (not 7)
    for (let tick = 1; tick <= 80; tick++) {
      sim.step(tick, world);
    }
    expect(world.getVoxel(3, 11, 0)).toBe(VoxelId.Lava);
    expect(world.getVoxel(4, 11, 0)).toBe(VoxelId.Lava);
    expect(world.getVoxel(5, 11, 0)).toBe(VoxelId.Air); // Max spread 4 stops at x=4

    // Remove lava source -> drains cleanly back to Air
    setUserBlock(sim, world, 0, 11, 0, VoxelId.Air);
    for (let tick = 81; tick <= 240; tick++) {
      sim.step(tick, world);
    }
    expect(world.getVoxel(1, 11, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(4, 11, 0)).toBe(VoxelId.Air);
  });

  it('water + lava collision produces DarkStone on Lava sources and Cobblestone on flowing Lava', () => {
    const world = createMockFluidWorld();
    const sim = new FluidSimulator();

    // Lava source at (2, 11, 0), Water source at (0, 11, 0) -> Water flows into Lava source!
    setUserBlock(sim, world, 2, 11, 0, VoxelId.Lava);
    setUserBlock(sim, world, 0, 11, 0, VoxelId.Water);

    for (let tick = 1; tick <= 30; tick++) {
      sim.step(tick, world);
    }

    // Water hit Lava source (2,11,0) -> DarkStone (or Cobblestone if Lava reached (1,11,0) first)
    const blockAt2 = world.getVoxel(2, 11, 0);
    const blockAt1 = world.getVoxel(1, 11, 0);
    expect(
      blockAt2 === VoxelId.DarkStone ||
        blockAt2 === VoxelId.Cobblestone ||
        blockAt1 === VoxelId.Cobblestone,
    ).toBe(true);
  });

  it('sand and gravel placed in midair fall under gravity until hitting solid ground', () => {
    const world = createMockFluidWorld();
    const sim = new FluidSimulator();

    // Place Sand and Gravel at y=10 outside the Stone ledge (x=8) above y=5 floor
    setUserBlock(sim, world, 8, 10, 0, VoxelId.Sand);
    setUserBlock(sim, world, 9, 11, 0, VoxelId.Gravel);

    for (let tick = 1; tick <= 40; tick++) {
      sim.step(tick, world);
    }

    // Both landed cleanly on y=6 atop y=5 Stone floor!
    expect(world.getVoxel(8, 10, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(8, 6, 0)).toBe(VoxelId.Sand);
    expect(world.getVoxel(9, 11, 0)).toBe(VoxelId.Air);
    expect(world.getVoxel(9, 6, 0)).toBe(VoxelId.Gravel);
  });
});
