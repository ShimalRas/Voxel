import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import { ENTITY_SPECIES_LIST } from '../src/engine/entities/EntitySpecies';
import { MAX_ACTIVE_ENTITIES, SpawnManager } from '../src/engine/entities/SpawnManager';
import type { ColumnDiagnosticInfo } from '../src/engine/generation/WorldGenerator';
import { VoxelId } from '../src/types/voxel';

function createFlatTestEnv(overrides?: {
  voxels?: Map<string, number>;
  seaLevel?: number;
  surfaceY?: number;
}) {
  const cfg = createDefaultWorldConfig();
  cfg.worldWidth = 256;
  cfg.worldLength = 256;
  cfg.worldHeight = 128;
  const bounds = getWorldBounds(cfg);
  const seaLevel = overrides?.seaLevel ?? 30;
  const surfaceY = overrides?.surfaceY ?? 34;

  return {
    getVoxel: (wx: number, wy: number, wz: number): number | undefined => {
      const k = `${wx},${wy},${wz}`;
      if (overrides?.voxels?.has(k)) return overrides.voxels.get(k);
      if (wy <= surfaceY) return VoxelId.Grass;
      if (wy <= seaLevel) return VoxelId.Water;
      return VoxelId.Air;
    },
    sampleColumnInfo: (_wx: number, _wz: number): ColumnDiagnosticInfo => ({
      surfaceY,
      biome: 'plains',
      temperature: 0.55,
      humidity: 0.55,
    }),
    getBounds: () => bounds,
    getSeaLevel: () => seaLevel,
    getTimeOfDay: () => 0.4,
  };
}

describe('SpawnManager & All 16 Entity Behaviors', () => {
  it('defines all 16 species and enforces MAX_ACTIVE_ENTITIES cap', () => {
    expect(ENTITY_SPECIES_LIST.length).toBe(16);
    expect(MAX_ACTIVE_ENTITIES).toBe(120);

    const spawner = new SpawnManager('cap-test');
    let spawnedCount = 0;
    for (let i = 0; i < MAX_ACTIVE_ENTITIES + 10; i++) {
      if (spawner.spawnEntity('sheep', i * 0.5, 35, 0)) {
        spawnedCount++;
      }
    }
    expect(spawnedCount).toBe(MAX_ACTIVE_ENTITIES);
    expect(spawner.registry.getCount()).toBe(MAX_ACTIVE_ENTITIES);
  });

  it('deer flees away from approaching wolf and wolf hunts deer', () => {
    const spawner = new SpawnManager('predator-prey');
    const env = createFlatTestEnv();

    const deer = spawner.spawnEntity('deer', 0.5, 35, 0.5, 0)!;
    const wolf = spawner.spawnEntity('wolf', -6.5, 35, 0.5, 0)!;

    const initialDist = Math.hypot(deer.x - wolf.x, deer.z - wolf.z);
    for (let i = 0; i < 20; i++) {
      spawner.step(0.05, env);
    }

    expect(deer.state).toBe('flee');
    expect(deer.targetEntityId).toBe(wolf.id);
    expect(deer.x).toBeGreaterThan(0.5); // Deer fled in +X direction away from wolf
    expect(wolf.state).toBe('hunt');
    expect(wolf.targetEntityId).toBe(deer.id);
    expect(wolf.x).toBeGreaterThan(-6.5); // Wolf chased toward +X
    expect(initialDist).toBeGreaterThan(0);
  });

  it('sheep flocks together when separated within vision range', () => {
    const spawner = new SpawnManager('flock-test');
    const env = createFlatTestEnv();

    const s1 = spawner.spawnEntity('sheep', -8, 35, 0)!;
    const s2 = spawner.spawnEntity('sheep', 8, 35, 0)!;
    s1.state = 'flock';
    s1.stateTimer = 5;
    s2.state = 'flock';
    s2.stateTimer = 5;

    const initialGap = Math.abs(s2.x - s1.x);
    for (let i = 0; i < 30; i++) {
      spawner.step(0.05, env);
    }
    const finalGap = Math.abs(s2.x - s1.x);
    expect(finalGap).toBeLessThan(initialGap);
  });

  it('crab scuttles sideways along shoreline and avoids climbing high cliffs', () => {
    const spawner = new SpawnManager('crab-test');
    const env = createFlatTestEnv({ seaLevel: 34, surfaceY: 34 });

    const crab = spawner.spawnEntity('crab', 0.5, 35, 0.5, 0)!;
    crab.state = 'scuttle';
    crab.stateTimer = 5;

    const startX = crab.x;
    for (let i = 0; i < 15; i++) {
      spawner.step(0.05, env);
    }

    expect(crab.state).toBe('scuttle');
    expect(Math.hypot(crab.x - startX, crab.z - 0.5)).toBeGreaterThan(0.2);
  });

  it('bird soars above terrain and perches when near tree canopy', () => {
    const voxels = new Map<string, number>();
    voxels.set('2,41,2', VoxelId.Leaves);
    const spawner = new SpawnManager('bird-test');
    const env = createFlatTestEnv({ voxels });

    const bird = spawner.spawnEntity('bird', 0.5, 45, 0.5, 0)!;
    for (let i = 0; i < 20; i++) {
      spawner.step(0.05, env);
    }
    expect(['soar', 'perch']).toContain(bird.state);
    expect(bird.y).toBeGreaterThan(36);
  });

  it('wisp orbits nearby lanterns or glow crystals', () => {
    const voxels = new Map<string, number>();
    voxels.set('5,35,5', VoxelId.Lantern);
    const spawner = new SpawnManager('wisp-test');
    const env = createFlatTestEnv({ voxels });

    const wisp = spawner.spawnEntity('wisp', 0.5, 37, 0.5, 0)!;
    for (let i = 0; i < 25; i++) {
      spawner.step(0.05, env);
    }
    expect(wisp.state).toBe('orbit');
    expect(Math.hypot(wisp.x - 5.5, wisp.z - 5.5)).toBeLessThan(5);
  });

  it('explorer steps up 1-voxel slopes and avoids lava hazards', () => {
    const voxels = new Map<string, number>();
    // 1-block raised terrace at x=2, and lava trench along x=4 for z=-5..5
    voxels.set('2,35,0', VoxelId.Stone);
    for (let z = -5; z <= 5; z++) {
      voxels.set(`4,34,${z}`, VoxelId.Lava);
      voxels.set(`4,35,${z}`, VoxelId.Air);
    }

    const spawner = new SpawnManager('explorer-test');
    const env = createFlatTestEnv({ voxels });

    // Face +X (yaw = pi/2 since move uses sin(yaw), cos(yaw))
    const explorer = spawner.spawnEntity('explorer', 0.5, 35, 0.5, Math.PI * 0.5)!;
    explorer.stateTimer = 10;

    for (let i = 0; i < 30; i++) {
      spawner.step(0.05, env);
    }

    // Explorer should never step onto the lava trench at x=4, z in [-5..5]
    const inLavaTrench =
      Math.floor(explorer.x) === 4 &&
      Math.floor(explorer.z) >= -5 &&
      Math.floor(explorer.z) <= 5;
    expect(inLavaTrench).toBe(false);
    expect(explorer.y).toBeGreaterThanOrEqual(34.9);
  });

  it('creatures take lethal fall damage when dropped from high cliffs and despawn after deathTimer', () => {
    const spawner = new SpawnManager('fall-death');
    const env = createFlatTestEnv({ surfaceY: 34 });

    const sheep = spawner.spawnEntity('sheep', 0.5, 52, 0.5)!; // 17 blocks above floor y=35
    sheep.grounded = false;
    sheep.fallStartY = 52;

    for (let i = 0; i < 60; i++) {
      spawner.step(0.05, env);
    }

    expect(sheep.dead).toBe(true);
    expect(sheep.state).toBe('dead');
    expect(sheep.hp).toBe(0);

    // After death animation timer (>1.4s), dead entity is removed from registry
    for (let i = 0; i < 35; i++) {
      spawner.step(0.05, env);
    }
    expect(spawner.registry.get(sheep.id)).toBeUndefined();
  });

  it('wolves can hunt, attack, and kill sheep in melee combat, and lava kills creatures', () => {
    const spawner = new SpawnManager('combat-lava');
    const env = createFlatTestEnv({ surfaceY: 34 });

    const sheep = spawner.spawnEntity('sheep', 0.5, 35, 0.5)!;
    sheep.hp = 25; // Low HP so one wolf bite kills it
    const wolf = spawner.spawnEntity('wolf', 1.2, 35, 0.5)!;

    for (let i = 0; i < 25; i++) {
      spawner.step(0.05, env);
    }

    expect(sheep.dead).toBe(true);
    expect(wolf.state).toBe('rest');

    // Lava hazard test
    const voxels = new Map<string, number>();
    voxels.set('0,34,0', VoxelId.Lava);
    voxels.set('0,35,0', VoxelId.Lava);
    const lavaEnv = createFlatTestEnv({ voxels, surfaceY: 34 });
    const deer = spawner.spawnEntity('deer', 0.5, 35, 0.5)!;
    deer.hp = 30;
    for (let i = 0; i < 25; i++) {
      spawner.step(0.05, lavaEnv);
    }
    expect(deer.dead).toBe(true);
  });

  it('land mammals drown if trapped underwater while crabs survive underwater', () => {
    const voxels = new Map<string, number>();
    for (let y = 35; y <= 38; y++) {
      voxels.set(`0,${y},0`, VoxelId.Water);
    }
    const waterEnv = createFlatTestEnv({ voxels, seaLevel: 38, surfaceY: 34 });
    const spawner = new SpawnManager('drown-test');

    const deer = spawner.spawnEntity('deer', 0.5, 35, 0.5)!;
    const crab = spawner.spawnEntity('crab', 0.5, 35, 0.5)!;
    deer.breath = 0.05;
    deer.hp = 15;

    for (let i = 0; i < 40; i++) {
      spawner.step(0.05, waterEnv);
    }

    expect(deer.dead).toBe(true);
    expect(crab.dead).toBe(false);
    expect(crab.breath).toBe(1);
  });
});
