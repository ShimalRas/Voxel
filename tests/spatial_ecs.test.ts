import { syncLegacyEntity } from '../src/modules/ecology/LegacyEntityAdapter';
import { describe, expect, it } from 'vitest';
import { EntitySpatialIndex, EntityWorld } from '../src/engine';
import { SpawnManager } from '../src/engine/entities/SpawnManager';

describe('EntitySpatialIndex & EntityWorld Components', () => {
  it('matches brute-force radius, bounding-box, and nearest queries across 500 entities and clears stale moves/removals', () => {
    const index = new EntitySpatialIndex(8);
    const brute = new Map<string, { x: number; y: number; z: number }>();

    let seed = 1337;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 500; i++) {
      const id = `e-${i}`;
      const x = (rng() - 0.5) * 200;
      const y = 20;
      const z = (rng() - 0.5) * 200;
      index.insert(id, x, y, z);
      brute.set(id, { x, y, z });
    }

    // Move 100 entities across cells & delete 50 entities to verify zero stale entries
    for (let i = 0; i < 100; i++) {
      const id = `e-${i}`;
      const nx = (rng() - 0.5) * 200;
      const nz = (rng() - 0.5) * 200;
      index.update(id, nx, 20, nz);
      brute.set(id, { x: nx, y: 20, z: nz });
    }
    for (let i = 450; i < 500; i++) {
      const id = `e-${i}`;
      index.remove(id);
      brute.delete(id);
    }
    expect(index.size()).toBe(450);

    // Compare radius query against exact brute force
    const qx = 12.5;
    const qz = -18.25;
    const radius = 26;
    const indexedRadius = new Set(index.queryRadius(qx, qz, radius));
    const bruteRadius = new Set<string>();
    for (const [id, p] of brute.entries()) {
      if (Math.hypot(p.x - qx, p.z - qz) <= radius) {
        bruteRadius.add(id);
      }
    }
    expect(indexedRadius).toEqual(bruteRadius);

    // Compare bounding-box query against brute force
    const indexedBox = new Set(index.queryBox(-20, -10, 35, 42));
    const bruteBox = new Set<string>();
    for (const [id, p] of brute.entries()) {
      if (p.x >= -20 && p.x <= 35 && p.z >= -10 && p.z <= 42) {
        bruteBox.add(id);
      }
    }
    expect(indexedBox).toEqual(bruteBox);

    // Nearest query check
    const nearest = index.findNearest(qx, qz, 60);
    let expectedNearestId: string | null = null;
    let bestD2 = 60 * 60;
    for (const [id, p] of brute.entries()) {
      const d2 = (p.x - qx) ** 2 + (p.z - qz) ** 2;
      if (d2 <= bestD2) {
        bestD2 = d2;
        expectedNearestId = id;
      }
    }
    expect(nearest?.id ?? null).toBe(expectedNearestId);
  });

  it('supports EntityWorld component registration, queries, and legacy WorldEntity adapter up to 1,000 indexed units', () => {
    const world = new EntityWorld(8);
    world.registerComponentType('Mana');

    const e1 = world.createEntity('human');
    world.setComponent(e1.id, 'Transform', { x: 10, y: 20, z: 10, yaw: 0 });
    world.setComponent(e1.id, 'Health', { hp: 100, maxHp: 100, dead: false });
    world.setComponent(e1.id, 'Mana', { current: 80, max: 80 });

    const e2 = world.createEntity('deer');
    world.setComponent(e2.id, 'Transform', { x: 14, y: 20, z: 10, yaw: 0 });
    world.setComponent(e2.id, 'Health', { hp: 70, maxHp: 70, dead: false });

    expect(world.queryByComponents(['Transform', 'Mana']).map((r) => r.id)).toEqual([e1.id]);
    expect(world.queryRadius(12, 10, 5, { kind: 'deer' }).map((r) => r.id)).toEqual([e2.id]);

    // Legacy SpawnManager adapter test + scaled benchmark check (1,000 spatial entries)
    const spawner = new SpawnManager('spatial-adapt');
    const hero = spawner.spawnEntity('dragonoid', 40, 22, 40)!;
    syncLegacyEntity(world, hero);
    expect(world.hasComponent(hero.id, 'Transform')).toBe(true);
    expect(world.hasComponent(hero.id, 'Faction')).toBe(true);

    for (let i = 0; i < 997; i++) {
      const rec = world.createEntity('sheep');
      world.setComponent(rec.id, 'Transform', {
        x: (i % 50) * 4 - 100,
        y: 20,
        z: Math.floor(i / 50) * 4 - 40,
        yaw: 0,
      });
    }
    expect(world.getCount()).toBe(1000);
    const nearby = world.queryRadius(40, 40, 8, { kind: 'dragonoid' });
    expect(nearby.map((r) => r.id)).toEqual([hero.id]);
  });
});
