import { describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/engine/entities/EntityWorld';
import { SystemScheduler } from '../src/engine/core/SystemScheduler';
import { SimulationClock } from '../src/engine/simulation/SimulationClock';

describe('Runtime spatial, scheduling and timing integrity', () => {
  it('removes Transform entries, validates replacements and tracks negative cell movement', () => {
    const world = new EntityWorld(8);
    const entity = world.createEntity('machine');
    world.setComponent(entity.id, 'Transform', { x: -9, y: 2, z: -9, yaw: 0 });
    expect(world.queryRadius(-9, -9, 1)).toHaveLength(1);
    world.setComponent(entity.id, 'Transform', { x: 9, y: 2, z: 9, yaw: 0 });
    expect(world.queryRadius(-9, -9, 1)).toHaveLength(0);
    expect(world.queryRadius(9, 9, 1)).toHaveLength(1);
    expect(() => world.setComponent(entity.id, 'Transform', { x: NaN, y: 2, z: 9, yaw: 0 })).toThrow(/finite/);
    expect(world.queryRadius(9, 9, 1)).toHaveLength(1);
    world.removeComponent(entity.id, 'Transform');
    expect(world.queryRadius(9, 9, 1)).toHaveLength(0);
    expect(world.queryRadius(0, 0, Infinity)).toHaveLength(0);
  });

  it('rejects missing dependencies, reversed phases and cycles without poisoning registration', () => {
    const scheduler = new SystemScheduler();
    scheduler.register({ id: 'dependent', phase: 'movement', dependencies: ['missing'], update() {} });
    expect(() => scheduler.step(1, 0.05, 0.05)).toThrow(/missing/i);
    scheduler.register({ id: 'missing', phase: 'cleanup', update() {} });
    expect(() => scheduler.validateDependencies()).toThrow(/later phase/i);
    scheduler.clear();
    scheduler.register({ id: 'a', phase: 'movement', dependencies: ['b'], update() {} });
    expect(() => scheduler.register({ id: 'b', phase: 'movement', dependencies: ['a'], update() {} })).toThrow(/circular/i);
    scheduler.register({ id: 'b', phase: 'movement', update() {} });
    expect(scheduler.getOrderedIds()).toEqual(['b', 'a']);
  });

  it('preserves seven-Hz remainder and resets/pauses scheduling without catch-up bursts', () => {
    const scheduler = new SystemScheduler();
    let runs = 0, elapsed = 0;
    scheduler.register({ id: 'seven', phase: 'gameplay', frequencyHz: 7,
      update: ({ effectiveDt }) => { runs++; elapsed += effectiveDt; } });
    for (let i = 1; i <= 1000; i++) scheduler.step(i, 0.05, i * 0.05);
    expect(runs).toBe(350);
    expect(elapsed).toBeCloseTo(50, 9);
    scheduler.setEnabled('seven', false);
    for (let i = 1; i <= 100; i++) scheduler.step(i, 0.05, i * 0.05);
    expect(runs).toBe(350);
    scheduler.reset(); scheduler.setEnabled('seven', true);
    scheduler.step(1, 0.05, 0.05); scheduler.step(2, 0.05, 0.1);
    expect(runs).toBe(350);
    scheduler.step(3, 0.05, 0.15);
    expect(runs).toBe(351);
  });

  it('reports achieved speed and discarded time instead of copying a requested 100x', () => {
    const clock = new SimulationClock(20);
    clock.setPaused(false); clock.setSpeedMultiplier(100);
    clock.advance(0.1);
    const timing = clock.getTimingSnapshot();
    expect(timing.requestedSpeed).toBe(100);
    expect(timing.effectiveSpeed).toBeCloseTo(4);
    expect(timing.overloaded).toBe(true);
    expect(timing.droppedSeconds).toBeGreaterThan(9);
    clock.setPaused(true);
    expect(clock.getTimingSnapshot().effectiveSpeed).toBe(0);
    clock.restore(clock.serialize());
    expect(clock.getTimingSnapshot().backlogSeconds).toBe(0);
  });
});
