import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import {
  createEngineRuntime,
  NullRenderBackend,
  VoxelId,
  parseAndValidateModularWorldJson,
  serializeModularWorldExportJson,
} from '../src/engine';
import { runHeadlessSimulation } from '../src/examples/headlessSimulation';
import { createFantasySandboxPlugins } from '../src/plugins/FantasySandboxPack';
import { StandardMaterialsPlugin } from '../src/plugins/StandardMaterialsPlugin';
import type { CivilizationPluginService } from '../src/plugins/WildlifeEcologyPlugin';
import type { SpawnManager } from '../src/engine/entities/SpawnManager';

describe('Headless Runtime, Plugin Modularity & v3 Persistence Migration', () => {
  it('runs a pure terrain-only EngineRuntime without fantasy plugins, magic, dragons, or civilizations', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldWidth = 128;
    cfg.worldLength = 128;
    cfg.worldHeight = 64;
    cfg.workerCount = 0;

    const runtime = createEngineRuntime({
      config: cfg,
      renderBackend: new NullRenderBackend(),
      plugins: [new StandardMaterialsPlugin()],
    });

    expect(runtime.renderBackend.isHeadless).toBe(true);
    expect(runtime.plugins.has('fantasy:civilization')).toBe(false);
    expect(runtime.plugins.has('fantasy:magic')).toBe(false);
    expect(runtime.registries.materials.resolveNumericId('standard:grass')).toBe(VoxelId.Grass);

    runtime.setVoxel(5, 25, 5, VoxelId.Cobblestone);
    runtime.step(10);
    const snap = runtime.getSnapshot();
    expect(snap.tickCount).toBe(10);
    expect(snap.editedVoxels).toBe(1);
    expect(snap.entityCount).toBe(0);

    runtime.dispose();
  });

  it('executes the automated headless simulation example cleanly in both terrain and fantasy modes', () => {
    const terrainRun = runHeadlessSimulation({ enableFantasy: false, ticks: 15 });
    expect(terrainRun.snapshot.headless).toBe(true);
    expect(terrainRun.snapshot.tickCount).toBe(15);
    expect(terrainRun.modifiedStatus).toBe(`available:${VoxelId.Brick}`);

    const fantasyRun = runHeadlessSimulation({ enableFantasy: true, ticks: 20 });
    expect(fantasyRun.snapshot.tickCount).toBe(20);
    expect(fantasyRun.snapshot.entityCount).toBeGreaterThan(0);
    expect(fantasyRun.savedRecord.enabledPlugins.map((p) => p.id)).toContain('fantasy:civilization');
  });

  it('round-trips modular v3 saves, preserves unknown plugin states, and restores fantasy civilizations + Dragonoids', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldWidth = 128;
    cfg.worldLength = 128;
    cfg.worldHeight = 64;
    cfg.workerCount = 0;

    const rt1 = createEngineRuntime({
      config: cfg,
      renderBackend: new NullRenderBackend(),
      plugins: createFantasySandboxPlugins(),
    });

    // Advance runtime, found a Dragonoid settlement via GodModePlugin, and add custom unknown plugin payload
    rt1.step(10);
    const god = rt1.getPluginContext().getPluginService<{ invokePower: (id: string, x: number, y: number, z: number) => string }>('fantasy:god-mode')!;
    const msg = god.invokePower('found_dragonoid', 16, 20, 16);
    expect(msg).toContain('Dragonoid');

    const exported = rt1.saveWorld();
    exported.pluginStates['thirdparty:weather-mod'] = { seasonScore: 42, stormActive: true };
    const json = serializeModularWorldExportJson(exported);
    rt1.dispose();

    // Load into a terrain-only runtime (without fantasy OR thirdparty plugins) -> unknown plugin states MUST NOT be dropped!
    const terrainRt = createEngineRuntime({
      config: cfg,
      renderBackend: new NullRenderBackend(),
      plugins: [new StandardMaterialsPlugin()],
    });
    const loadTerrainResult = terrainRt.loadWorld(parseAndValidateModularWorldJson(json));
    expect(loadTerrainResult.preservedUnknownPlugins).toContain('thirdparty:weather-mod');
    expect(loadTerrainResult.preservedUnknownPlugins).toContain('fantasy:civilization');

    const reSavedFromTerrain = terrainRt.saveWorld();
    expect(reSavedFromTerrain.pluginStates['thirdparty:weather-mod']).toEqual({
      seasonScore: 42,
      stormActive: true,
    });
    expect(reSavedFromTerrain.pluginStates['fantasy:civilization']).toBeDefined();
    terrainRt.dispose();

    // Load that re-saved world back into a full Fantasy runtime -> Dragonoids, Dragon, and starter Human town are intact!
    const rt2 = createEngineRuntime({
      config: cfg,
      renderBackend: new NullRenderBackend(),
      plugins: createFantasySandboxPlugins(),
    });
    rt2.loadWorld(reSavedFromTerrain);
    const civ = rt2.getPluginContext().getPluginService<CivilizationPluginService>('fantasy:civilization')!;
    const spawner = rt2.getPluginContext().getPluginService<SpawnManager>('ecology:wildlife')!;
    expect(civ.settlementManager.getCount()).toBeGreaterThanOrEqual(1);
    expect(spawner.registry.getAll().some((e) => e.kind === 'dragonoid')).toBe(true);
    expect(spawner.registry.getAll().some((e) => e.role === 'dragon')).toBe(true);
    rt2.dispose();
  });
});
