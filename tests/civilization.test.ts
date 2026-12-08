import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { FactionManager } from '../src/engine/civilization/FactionManager';
import { findVoxelPath } from '../src/engine/civilization/Pathfinder';
import { SettlementManager } from '../src/engine/civilization/SettlementManager';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import type { EntityEnvironment } from '../src/engine/entities/behaviors/BehaviorUtils';
import { updateCitizenBehavior } from '../src/engine/entities/behaviors/CitizenBehavior';
import { updateDragonBehavior } from '../src/engine/entities/behaviors/DragonBehavior';
import { SpawnManager } from '../src/engine/entities/SpawnManager';
import type { ColumnDiagnosticInfo } from '../src/engine/generation/WorldGenerator';
import { applyGodPower } from '../src/engine/godmode/GodPowers';
import { SpellSystem } from '../src/engine/magic/SpellSystem';
import { VoxelId } from '../src/types/voxel';
import type { WorldBounds } from '../src/types/world';

interface MockWorldHarness {
  voxels: Map<string, number>;
  env: EntityEnvironment;
  setVoxel(wx: number, wy: number, wz: number, id: number): void;
  getVoxel(wx: number, wy: number, wz: number): number;
  bounds: WorldBounds;
}

function createMockWorld(floorY = 20): MockWorldHarness {
  const voxels = new Map<string, number>();
  const cfg = createDefaultWorldConfig();
  cfg.worldWidth = 128;
  cfg.worldLength = 128;
  cfg.worldHeight = 64;
  const bounds = getWorldBounds(cfg);

  const key = (wx: number, wy: number, wz: number): string =>
    `${Math.floor(wx)},${Math.floor(wy)},${Math.floor(wz)}`;

  const getVoxel = (wx: number, wy: number, wz: number): number => {
    const iy = Math.floor(wy);
    if (iy <= bounds.minY) return VoxelId.Bedrock;
    if (iy > bounds.maxY) return VoxelId.Air;
    const explicit = voxels.get(key(wx, iy, wz));
    if (explicit !== undefined) return explicit;
    if (iy < floorY) return VoxelId.Stone;
    if (iy === floorY) return VoxelId.Grass;
    return VoxelId.Air;
  };

  const setVoxel = (wx: number, wy: number, wz: number, id: number): void => {
    voxels.set(key(wx, wy, wz), id);
  };

  const env: EntityEnvironment = {
    getVoxel,
    setVoxel: (wx, wy, wz, id) => {
      setVoxel(wx, wy, wz, id);
      return true;
    },
    sampleColumnInfo: (): ColumnDiagnosticInfo => ({
      surfaceY: floorY,
      biome: 'plains',
      temperature: 0.55,
      humidity: 0.55,
    }),
    getBounds: () => bounds,
    getSeaLevel: () => 8,
    getTimeOfDay: () => 0.4,
    getAllEntities: () => [],
    nextRandom: () => 0.5,
  };

  return { voxels, env, setVoxel, getVoxel, bounds };
}

describe('Pathfinder (2.5D Voxel A*)', () => {
  it('routes around an obstacle and lava wall to reach the goal', () => {
    const world = createMockWorld(20);
    // Build a stone + lava barrier across x = 4, z = -3..3
    for (let z = -3; z <= 3; z++) {
      world.setVoxel(4, 21, z, VoxelId.Stone);
      world.setVoxel(4, 22, z, VoxelId.Stone);
      world.setVoxel(4, 23, z, VoxelId.Stone);
    }
    world.setVoxel(4, 20, 4, VoxelId.Lava);

    const path = findVoxelPath(0, 0, 21, 8, 0, world.env, { maxNodes: 300 });
    expect(path.length).toBeGreaterThan(2);
    const last = path[path.length - 1];
    expect(Math.floor(last.x)).toBe(8);
    expect(Math.floor(last.z)).toBe(0);

    // Ensure no waypoint lands inside the stone wall or on the lava tile
    for (const node of path) {
      const ix = Math.floor(node.x);
      const iz = Math.floor(node.z);
      if (ix === 4) {
        expect(iz < -3 || iz > 4).toBe(true);
      }
    }
  });
});

describe('FactionManager Diplomacy & Stockpiles', () => {
  it('manages pairwise diplomatic stances and resource consumption', () => {
    const fm = new FactionManager();
    const humans = fm.createFaction('human');
    const dwarfs = fm.createFaction('dwarf');
    const orcs = fm.createFaction('orc');

    expect(fm.getRelation(humans.id, dwarfs.id)).toBe('allied');
    expect(fm.getRelation(humans.id, orcs.id)).toBe('hostile');

    fm.setRelation(humans.id, orcs.id, 'neutral');
    expect(fm.getRelation(humans.id, orcs.id)).toBe('neutral');
    expect(fm.getRelation(orcs.id, humans.id)).toBe('neutral');

    const startWood = humans.stockpile.wood;
    fm.addResource(humans.id, 'wood', 10);
    expect(humans.stockpile.wood).toBe(startWood + 10);

    expect(fm.consumeResources(humans.id, { wood: 15, stone: 5 })).toBe(true);
    expect(humans.stockpile.wood).toBe(startWood - 5);
    expect(fm.consumeResources(humans.id, { crystal: 999 })).toBe(false);
  });
});

describe('SettlementManager & CitizenBehavior', () => {
  it('founds a settlement, places blueprint blocks via workers, and obeys move/attack orders', () => {
    const world = createMockWorld(20);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('civ-test');

    const humans = fm.createFaction('human');
    const orcs = fm.createFaction('orc');

    const worldIface = {
      getVoxel: (wx: number, wy: number, wz: number) => world.getVoxel(wx, wy, wz),
      setVoxelFromSimulation: (wx: number, wy: number, wz: number, id: number) => {
        world.setVoxel(wx, wy, wz, id);
        return true;
      },
      sampleSurfaceY: () => 20,
      getSeaLevel: () => 8,
    };

    const settlement = sm.foundSettlement(humans.id, 'human', 10, 21, 10, worldIface, spawner);
    expect(sm.getCount()).toBe(1);
    expect(settlement.buildQueue.length).toBeGreaterThan(0);

    const activeJob = settlement.buildQueue[0];
    const targetBlock = activeJob.blocks[0];

    const entities = spawner.registry.getAll();
    const worker = entities.find((e) => e.factionId === humans.id && e.role === 'worker');
    const guard = entities.find((e) => e.factionId === humans.id && e.role === 'guard');
    expect(worker).toBeDefined();
    expect(guard).toBeDefined();

    // Place worker near the blueprint site and step CitizenBehavior (before hostile arrives)
    if (worker) {
      worker.x = activeJob.originX + 0.5;
      worker.z = activeJob.originZ + 0.5;
      worker.y = 21;
      worker.stateTimer = 0;
    }

    const fullEnv: EntityEnvironment = {
      ...world.env,
      getAllEntities: () => spawner.registry.getAll(),
      factionManager: fm,
      settlementManager: sm,
      spawnEntity: (kind, x, y, z, opts) => spawner.spawnEntity(kind, x, y, z, undefined, opts),
    };

    if (worker) {
      updateCitizenBehavior(worker, 0.25, fullEnv);
      expect(activeJob.placedCount).toBeGreaterThan(0);
      expect(
        world.getVoxel(
          activeJob.originX + targetBlock.dx,
          activeJob.originY + targetBlock.dy,
          activeJob.originZ + targetBlock.dz,
        ),
      ).toBe(targetBlock.voxelId);
    }

    const orcWarrior = spawner.spawnEntity('orc', 22, 21, 10, 0, {
      factionId: orcs.id,
      role: 'guard',
    });
    expect(orcWarrior).not.toBeNull();

    // Commander direct Move order + Attack order
    if (guard && orcWarrior) {
      const startGuardX = guard.x;
      guard.order = { type: 'move', x: 16, y: 21, z: 10 };
      updateCitizenBehavior(guard, 0.2, fullEnv);
      expect(guard.state).toBe('march');
      expect(guard.x).toBeGreaterThan(startGuardX);

      guard.x = orcWarrior.x - 1.0;
      guard.z = orcWarrior.z;
      guard.y = orcWarrior.y;
      guard.attackCooldown = 0;
      const beforeHp = orcWarrior.hp;
      guard.order = { type: 'attack', targetId: orcWarrior.id };
      updateCitizenBehavior(guard, 0.2, fullEnv);
      expect(orcWarrior.hp).toBeLessThan(beforeHp);
    }
  });
});

describe('SpellSystem & DragonBehavior', () => {
  it('melts ice with fireball, freezes water with frost_nova, craters with meteor, and drives dragon attacks', () => {
    const world = createMockWorld(20);
    const fm = new FactionManager();
    const spells = new SpellSystem();
    const spawner = new SpawnManager('magic-test');

    // Place ice & water patches
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        world.setVoxel(dx, 20, dz, VoxelId.Ice);
        world.setVoxel(20 + dx, 20, dz, VoxelId.Water);
      }
    }

    const spellWorld = {
      getVoxel: (wx: number, wy: number, wz: number) => world.getVoxel(wx, wy, wz),
      setVoxelFromSimulation: (wx: number, wy: number, wz: number, id: number) => {
        world.setVoxel(wx, wy, wz, id);
        return true;
      },
      getBounds: () => world.bounds,
    };

    // 1) Fireball melts ice -> water/lava
    spells.applySpellImpact(
      'fireball',
      0.5,
      20.5,
      0.5,
      null,
      null,
      spellWorld,
      spawner.registry.getAll(),
      (k, x, y, z, o) => spawner.spawnEntity(k, x, y, z, undefined, o),
      fm,
    );
    const centerAfterFire = world.getVoxel(0, 20, 0);
    expect(centerAfterFire === VoxelId.Water || centerAfterFire === VoxelId.Lava).toBe(true);

    // 2) Frost nova freezes water -> ice
    spells.applySpellImpact(
      'frost_nova',
      20.5,
      20.5,
      0.5,
      null,
      null,
      spellWorld,
      spawner.registry.getAll(),
      (k, x, y, z, o) => spawner.spawnEntity(k, x, y, z, undefined, o),
      fm,
    );
    expect(world.getVoxel(20, 20, 0)).toBe(VoxelId.Ice);

    // 3) Meteor blasts a molten crater
    spells.applySpellImpact(
      'meteor',
      -19.5,
      20.5,
      0.5,
      null,
      null,
      spellWorld,
      spawner.registry.getAll(),
      (k, x, y, z, o) => spawner.spawnEntity(k, x, y, z, undefined, o),
      fm,
    );
    expect(world.getVoxel(-20, 20, 0)).toBe(VoxelId.Lava);
    expect(world.getVoxel(-18, 20, 0)).toBe(VoxelId.Air);

    // 4) Fire dragon dives & breathes fire on nearby prey
    const dragon = spawner.spawnEntity('fire_dragon', 30, 28, 30);
    const sheep = spawner.spawnEntity('sheep', 32, 21, 30);
    expect(dragon).not.toBeNull();
    expect(sheep).not.toBeNull();

    if (dragon && sheep) {
      dragon.attackCooldown = 0;
      const env: EntityEnvironment = {
        ...world.env,
        getAllEntities: () => spawner.registry.getAll(),
        factionManager: fm,
        spellSystem: spells,
        spawnEntity: (k, x, y, z, o) => spawner.spawnEntity(k, x, y, z, undefined, o),
      };
      updateDragonBehavior(dragon, 0.2, env);
      expect(dragon.state === 'dive' || dragon.state === 'breath').toBe(true);
      expect(spells.projectiles.length + (sheep.hp < sheep.maxHp ? 1 : 0)).toBeGreaterThan(0);
    }
  });
});

describe('GodPowers', () => {
  it('raises terrain, blooms an oasis, and founds an elven outpost', () => {
    const world = createMockWorld(20);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('god-test');
    const spells = new SpellSystem();

    const ctx = {
      getVoxel: (wx: number, wy: number, wz: number) => world.getVoxel(wx, wy, wz),
      setVoxelFromSimulation: (wx: number, wy: number, wz: number, id: number) => {
        world.setVoxel(wx, wy, wz, id);
        return true;
      },
      sampleSurfaceY: () => 20,
      getSeaLevel: () => 8,
      getBounds: () => world.bounds,
      factionManager: fm,
      settlementManager: sm,
      spawnManager: spawner,
      spellSystem: spells,
    };

    applyGodPower('raise_terrain', 0, 20, 0, ctx);
    expect(world.getVoxel(0, 22, 0)).not.toBe(VoxelId.Air);

    applyGodPower('oasis_bloom', 25, 20, 25, ctx);
    expect(world.getVoxel(25, 20, 25)).toBe(VoxelId.Water);

    const msg = applyGodPower('found_elf', -18, 20, -18, ctx);
    expect(msg).toContain('Elf');
    expect(sm.getCount()).toBe(1);
    expect(spawner.registry.getCount()).toBeGreaterThanOrEqual(4);
  });
});
