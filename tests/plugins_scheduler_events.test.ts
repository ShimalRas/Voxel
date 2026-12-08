import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { createEngineRuntime, NullRenderBackend, SystemScheduler, PluginManager, EngineEventBus } from '../src/engine';
import type { EnginePlugin } from '../src/engine';

describe('PluginManager, SystemScheduler & EngineEventBus', () => {
  it('resolves topological plugin order, rejects duplicates/missing deps/cycles, and cleans up on dispose', () => {
    const pm = new PluginManager();
    const order: string[] = [];

    const pluginB: EnginePlugin = {
      id: 'test:b',
      version: '1.0.0',
      dependencies: ['test:a'],
      initialize: (ctx) => {
        order.push('b');
        ctx.events.on('simulation.tick', () => {}, 'test:b');
        ctx.scheduler.register({
          id: 'sys:b',
          phase: 'gameplay',
          ownerId: 'test:b',
          update: () => {},
        });
      },
      dispose: () => {
        order.push('dispose:b');
      },
    };
    const pluginA: EnginePlugin = {
      id: 'test:a',
      version: '1.0.0',
      initialize: () => order.push('a'),
      dispose: () => order.push('dispose:a'),
    };

    // Register B before A -> initialization must run A then B
    pm.register(pluginB);
    pm.register(pluginA);
    expect(pm.resolveOrder()).toEqual(['test:a', 'test:b']);

    // Duplicate registration throws
    expect(() => pm.register(pluginA)).toThrow(/duplicate/i);

    // Circular dependency detection
    const cycPm = new PluginManager();
    cycPm.register({ id: 'x', version: '1.0', dependencies: ['y'], initialize: () => {} });
    cycPm.register({ id: 'y', version: '1.0', dependencies: ['x'], initialize: () => {} });
    expect(() => cycPm.resolveOrder()).toThrow(/circular/i);

    // Missing dependency detection
    const missPm = new PluginManager();
    missPm.register({ id: 'child', version: '1.0', dependencies: ['missing:core'], initialize: () => {} });
    expect(() => missPm.resolveOrder()).toThrow(/missing/i);

    // Full lifecycle cleanup inside EngineRuntime
    const cfg = createDefaultWorldConfig();
    cfg.workerCount = 0;
    const rt = createEngineRuntime({
      config: cfg,
      renderBackend: new NullRenderBackend(),
      plugins: [pluginB, pluginA],
    });
    expect(order).toEqual(['a', 'b']);
    expect(rt.events.getListenerCount('simulation.tick')).toBe(1);
    expect(rt.scheduler.get('sys:b')).toBeDefined();

    rt.plugins.disposePlugin('test:b', rt.getPluginContext());
    expect(rt.events.getListenerCount('simulation.tick')).toBe(0);
    expect(rt.scheduler.get('sys:b')).toBeUndefined();
    expect(order).toContain('dispose:b');

    rt.dispose();
    expect(order).toContain('dispose:a');
  });

  it('schedules multi-frequency systems in phase & dependency order and detects cycles', () => {
    const scheduler = new SystemScheduler();
    const calls: string[] = [];

    scheduler.register({
      id: 'move:second',
      phase: 'movement',
      dependencies: ['move:first'],
      frequencyHz: 20,
      update: () => calls.push('move:second'),
    });
    scheduler.register({
      id: 'move:first',
      phase: 'movement',
      frequencyHz: 20,
      update: () => calls.push('move:first'),
    });
    scheduler.register({
      id: 'input:early',
      phase: 'input',
      frequencyHz: 20,
      update: () => calls.push('input:early'),
    });
    scheduler.register({
      id: 'slow:economy',
      phase: 'gameplay',
      frequencyHz: 2, // fires every 0.5s -> once per 10 ticks at 20 Hz
      update: () => calls.push('slow:economy'),
    });

    // Step 10 ticks of 0.05s = 0.5s
    for (let t = 1; t <= 10; t++) {
      scheduler.step(t, 0.05, t * 0.05);
    }

    expect(calls.slice(0, 3)).toEqual(['input:early', 'move:first', 'move:second']);
    const econRuns = calls.filter((c) => c === 'slow:economy').length;
    expect(econRuns).toBe(1);

    // Dependency cycle detection
    const bad = new SystemScheduler();
    bad.register({ id: 's1', phase: 'physics', dependencies: ['s2'], update: () => {} });
    expect(() =>
      bad.register({ id: 's2', phase: 'physics', dependencies: ['s1'], update: () => {} }),
    ).toThrow(/circular/i);
  });

  it('handles EngineEventBus subscriptions, once, custom events & owner unsubscription', () => {
    const bus = new EngineEventBus();
    let ticks = 0;
    let onceCalls = 0;
    let customPayload = '';

    const unsub = bus.on('simulation.tick', () => ticks++, 'owner-1');
    bus.once('simulation.tick', () => onceCalls++);
    bus.onCustom<{ msg: string }>('fantasy:alert', (p) => {
      customPayload = p.msg;
    }, 'owner-1');

    bus.emit('simulation.tick', { tick: 1, dt: 0.05 });
    bus.emit('simulation.tick', { tick: 2, dt: 0.05 });
    bus.emitCustom('fantasy:alert', { msg: 'Dragon sighted' });

    expect(ticks).toBe(2);
    expect(onceCalls).toBe(1);
    expect(customPayload).toBe('Dragon sighted');

    bus.offOwner('owner-1');
    bus.emit('simulation.tick', { tick: 3, dt: 0.05 });
    expect(ticks).toBe(2);
    expect(bus.getListenerCount()).toBe(0);
    unsub();
  });
});
