import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFantasyApplication } from '../src/apps/fantasy/FantasyApplication';
import type { FantasyCommand } from '../src/apps/fantasy/contracts';
import type { CommandResult } from '../src/engine/core/CommandResult';
import type { SpawnManager } from '../src/engine/entities/SpawnManager';
import type { CivilizationPluginService } from '../src/plugins/WildlifeEcologyPlugin';
import type { SpellSystem } from '../src/engine/magic/SpellSystem';
import { damageEntity } from '../src/engine/entities/behaviors/BehaviorUtils';
import { VoxelId } from '../src/types/voxel';
import { compatibilityConfig } from './fixtures/fantasyScenario';

const applications: ReturnType<typeof createFantasyApplication>[] = [];
function world(populated = false) {
  const app = createFantasyApplication({ config: compatibilityConfig(),
    policy: populated ? {} : { initialWildlife: 0, starterSettlement: false } });
  applications.push(app);
  return app;
}
function value<T>(result: CommandResult<T>): T {
  expect(result.status, result.message).toBe('accepted');
  if (result.status !== 'accepted') throw new Error(result.message);
  return result.value;
}
afterEach(() => { for (const app of applications.splice(0)) app.runtime.dispose(); });

describe('Fantasy application services and authoritative ownership', () => {
  it('preserves legacy policy, orders systems and executes every subsystem once per tick', () => {
    const { runtime, services } = world(true);
    expect(services.entities.count()).toBe(24);
    const spawner = runtime.plugins.getService<SpawnManager>('ecology:wildlife')!;
    const civ = runtime.plugins.getService<CivilizationPluginService>('fantasy:civilization')!;
    const magic = runtime.plugins.getService<SpellSystem>('fantasy:magic')!;
    const spies = [vi.spyOn(spawner, 'step'), vi.spyOn(civ.settlementManager, 'step'),
      vi.spyOn(magic, 'step'), vi.spyOn(runtime.chunkManager, 'stepPhysics')];
    const ticks = vi.fn(); runtime.events.on('simulation.tick', ticks);
    runtime.step();
    expect(runtime.clock.getTickCount()).toBe(1);
    expect(ticks).toHaveBeenCalledTimes(1);
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    const ordered = runtime.scheduler.getOrderedIds();
    const order = ['physics:fluid-simulator', 'fantasy:settlements', 'ecology:wildlife-step', 'fantasy:spell-system', 'ecology:entity-sync'];
    expect(order.map((id) => ordered.indexOf(id))).toEqual([...order.map((id) => ordered.indexOf(id))].sort((a, b) => a - b));
    runtime.createWorld(compatibilityConfig());
    expect(services.entities.count()).toBe(24);
    expect(services.settlements.list()).toHaveLength(1);
    expect(runtime.clock.getTickCount()).toBe(0);
    expect(runtime.scheduler.getMetrics().every((metric) => metric.runCount === 0)).toBe(true);
  });

  it('uses detached snapshots and validates group commands before changing orders', () => {
    const { services } = world();
    const a = value(services.entities.spawn('human', { x: -5, y: 17, z: -5 }));
    const b = value(services.entities.spawn('human', { x: -4, y: 17, z: -5 }));
    a.stats.strength = 9999;
    expect(services.entities.get(a.id)!.stats.strength).not.toBe(9999);
    const invalid = services.commands.execute({ type: 'move', entityIds: [a.id, 'missing'], target: { x: 1, y: 17, z: 1 } });
    expect(invalid.status).toBe('invalid-entity');
    expect(services.entities.get(a.id)!.order).toBeNull();
    expect(services.commands.execute({ type: 'move', entityIds: [a.id], target: { x: Infinity, y: 17, z: 1 } }).status).toBe('invalid-target');
    const receipt = value(services.commands.execute({ type: 'move', entityIds: [a.id, a.id, b.id], target: { x: 5, y: 17, z: 5 } }));
    expect(receipt.affectedIds).toEqual([a.id, b.id]);
    expect(services.entities.get(a.id)!.order).toEqual({ type: 'move', x: 5, y: 17, z: 5 });
    value(services.commands.execute({ type: 'stance', entityIds: [a.id], stance: 'passive' }));
    expect(services.entities.get(a.id)!.stance).toBe('passive');
    value(services.commands.execute({ type: 'clear-orders', entityIds: [a.id, b.id] }));
    expect(services.entities.get(a.id)!.order).toBeNull();
    expect(services.commands.execute({ type: 'patrol', entityIds: [a.id] } as unknown as FantasyCommand).status).toBe('unsupported-action');
    expect(services.commands.execute({ type: 'move' } as FantasyCommand).status).toBe('invalid-entity');
    value(services.entities.rename(a.id, '  Mira  '));
    expect(services.entities.get(a.id)!.name).toBe('Mira');
  });

  it('synchronizes explicit removals, legacy despawn, corpses, reset and plugin disposal', () => {
    const { runtime, services } = world();
    const spawner = runtime.plugins.getService<SpawnManager>('ecology:wildlife')!;
    const a = value(services.entities.spawn('deer', { x: -9, y: 17, z: -9 }));
    expect(services.entities.queryRadius(-9, -9, 1).map((entity) => entity.id)).toContain(a.id);
    spawner.registry.unregister(a.id);
    expect(runtime.entities.hasEntity(a.id)).toBe(false);
    const b = value(services.entities.spawn('deer', { x: 9, y: 17, z: 9 }));
    runtime.entities.removeEntity(b.id);
    expect(services.entities.get(b.id)).toBeUndefined();
    const corpse = value(services.entities.spawn('deer', { x: 12, y: 17, z: 12 }));
    damageEntity(spawner.registry.get(corpse.id)!, 100000, 0, 0);
    runtime.step();
    expect(services.entities.get(corpse.id)!.dead).toBe(true);
    expect(services.entities.queryRadius(12, 12, 2)).toEqual([]);
    runtime.step(60);
    expect(services.entities.get(corpse.id)).toBeUndefined();
    expect(runtime.entities.hasEntity(corpse.id)).toBe(false);
    for (let i = 0; i < 100; i++) {
      const entity = value(services.entities.spawn('deer', { x: -17, y: 17, z: -17 }));
      value(services.entities.remove(entity.id));
    }
    expect(runtime.entities.getCount()).toBe(0);
    value(services.entities.spawn('deer', { x: 17, y: 17, z: 17 }));
    runtime.plugins.disposePlugin('ecology:wildlife', runtime.getPluginContext());
    expect(runtime.entities.getCount()).toBe(0);
    expect(services.entities.spawn('deer', { x: 0, y: 17, z: 0 }).status).toBe('missing-capability');
  });

  it('retains reservations and refunds through service-based building requests', () => {
    const { services } = world(true);
    const settlement = services.settlements.list()[0];
    const before = services.factions.get(settlement.factionId)!;
    const job = value(services.settlements.requestBuilding(settlement.id, 'cottage', { x: -12, y: 16, z: -12 }));
    const reserved = services.factions.get(settlement.factionId)!;
    expect(reserved.stockpile).toEqual(before.stockpile);
    expect(reserved.reserved.wood).toBeGreaterThan(before.reserved.wood);
    expect(services.settlements.requestBuilding(settlement.id, 'cottage', { x: -12, y: 16, z: -12 }).status).toBe('invalid-target');
    value(services.settlements.cancelBuilding(settlement.id, job.id));
    const refunded = services.factions.get(settlement.factionId)!;
    expect(refunded.stockpile).toEqual(before.stockpile);
    expect(refunded.reserved).toEqual(before.reserved);
  });

  it('passes authoritative night time to citizens without rendering', () => {
    const { runtime, services } = world(true);
    const worker = services.entities.list().find((entity) => entity.kind === 'human' && entity.role === 'worker')!;
    const spawner = runtime.plugins.getService<SpawnManager>('ecology:wildlife')!;
    const live = spawner.registry.get(worker.id)!;
    live.x = 1; live.z = 1; live.energy = 0.8;
    runtime.setTimeOfDay(0.9);
    runtime.step();
    expect(services.entities.get(worker.id)!.activityDetail).toMatch(/sleep|night/i);
    expect(runtime.clock.getTickCount()).toBe(1);
    expect(runtime.getTimeOfDay()).toBe(0.9);
  });

  it('retains Dragonoid guardians and delivers attack orders to nearby dragons', () => {
    const { runtime, services } = world();
    value(services.settlements.found('dragonoid', { x: 0, y: 16, z: 0 }));
    const dragonoid = services.entities.list().find((entity) => entity.kind === 'dragonoid')!;
    const guardian = services.entities.list().find((entity) => entity.role === 'dragon')!;
    expect(guardian.factionId).toBe(dragonoid.factionId);
    const enemy = value(services.entities.spawn('orc', { x: 10, y: 17, z: 0 }));
    const receipt = value(services.commands.execute({ type: 'attack', entityIds: [dragonoid.id], targetId: enemy.id }));
    expect(receipt.ralliedDragons).toBeGreaterThan(0);
    expect(services.entities.get(guardian.id)!.order).toEqual({ type: 'attack', targetId: enemy.id });
    const before = services.entities.get(enemy.id)!.hp;
    runtime.step(100);
    const target = services.entities.get(enemy.id);
    expect(!target || target.hp < before).toBe(true);
  });

  it('preserves commands, plugin payloads and continuation across headless save/load', () => {
    const first = world(true);
    first.runtime.step(11);
    const record = first.services.persistence.save();
    record.pluginStates['unknown:example'] = { version: 8, future: { values: [1, 2, 3] } };
    const second = world();
    second.services.persistence.load(record);
    expect(second.services.entities.list()).toEqual(first.services.entities.list());
    expect(second.services.settlements.list()).toEqual(first.services.settlements.list());
    first.runtime.step(40); second.runtime.step(40);
    const a = first.runtime.saveWorld(), b = second.runtime.saveWorld();
    expect(b.pluginStates['ecology:wildlife']).toEqual(a.pluginStates['ecology:wildlife']);
    expect(b.edits).toEqual(a.edits);
    expect(b.pluginStates['unknown:example']).toEqual(record.pluginStates['unknown:example']);
    second.runtime.createWorld(compatibilityConfig());
    expect(second.runtime.saveWorld().pluginStates['unknown:example']).toBeUndefined();
  });

  it('clears missing plugin payloads on load and keeps world instances isolated', () => {
    const a = world(true), b = world();
    expect(b.services.entities.count()).toBe(0);
    const empty = b.runtime.saveWorld();
    a.runtime.loadWorld(empty);
    expect(a.services.entities.count()).toBe(0);
    expect(a.services.settlements.list()).toHaveLength(0);
    value(b.services.entities.spawn('sheep', { x: 3, y: 17, z: 3 }));
    expect(a.services.entities.count()).toBe(0);
    b.runtime.dispose();
    expect(b.services.entities.remove('anything').status).toBe('rejected');
  });

  it('enforces ability costs and records terrain changes without a renderer', () => {
    const { runtime, services } = world();
    const mage = value(services.entities.spawn('human', { x: 2, y: 17, z: 2 }, { role: 'mage' }));
    runtime.setVoxel(6, 16, 2, VoxelId.Water);
    value(services.abilities.cast('frost_nova', mage.id, { x: 6, y: 16, z: 2 }));
    expect(services.entities.get(mage.id)!.mana).toBeLessThan(mage.mana);
    expect(services.abilities.cast('frost_nova', mage.id, { x: 6, y: 16, z: 2 }).status).toBe('unavailable-resource');
    runtime.step(30);
    expect(runtime.worldQuery.getVoxel(6, 16, 2).voxelId).toBe(VoxelId.Ice);
  });
});
