import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { FactionManager } from '../src/engine/civilization/FactionManager';
import { SettlementManager } from '../src/engine/civilization/SettlementManager';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import { updateCitizenBehavior } from '../src/engine/entities/behaviors/CitizenBehavior';
import type { EntityEnvironment } from '../src/engine/entities/behaviors/BehaviorUtils';
import { SpawnManager } from '../src/engine/entities/SpawnManager';
import type { ColumnDiagnosticInfo } from '../src/engine/generation/WorldGenerator';
import { SpellSystem } from '../src/engine/magic/SpellSystem';
import {
  parseAndValidateWorldJson,
  serializeWorldExportJson,
  summarizeSavedWorld,
  validateAndMigrateWorldRecord,
} from '../src/engine/persistence/WorldStorage';
import { FluidSimulator } from '../src/engine/simulation/FluidSimulator';
import { SimulationClock } from '../src/engine/simulation/SimulationClock';
import { VoxelEditStore } from '../src/engine/world/VoxelEditStore';
import { createDefaultWorldRules, SAVE_FORMAT_VERSION, type SavedWorldRecordV2 } from '../src/types/persistence';
import { VoxelId } from '../src/types/voxel';

describe('v2 Persistence, Migration & Validation', () => {
  it('round-trips complete simulation state (edits, factions, settlements, construction, entities, clock, fluids, magic) and continues cleanly', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldWidth = 128;
    cfg.worldLength = 128;
    cfg.worldHeight = 64;
    const bounds = getWorldBounds(cfg);

    const editStore = new VoxelEditStore();
    const fluidSim = new FluidSimulator();
    const clock = new SimulationClock(20, 120);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager(cfg.seed);
    const spells = new SpellSystem();

    const getVoxel = (wx: number, wy: number, wz: number): number => {
      const edited = editStore.getVoxel(wx, wy, wz, cfg.chunkSize);
      if (edited !== undefined) return edited;
      if (wy <= 0) return VoxelId.Bedrock;
      if (wy < 20) return VoxelId.Stone;
      if (wy === 20) return VoxelId.Grass;
      return VoxelId.Air;
    };

    const setVoxelFromSim = (wx: number, wy: number, wz: number, id: number): boolean => {
      editStore.setVoxel(wx, wy, wz, id, cfg.chunkSize);
      return true;
    };

    const worldIface = {
      getVoxel,
      setVoxelFromSimulation: setVoxelFromSim,
      sampleSurfaceY: () => 20,
      getSeaLevel: () => 8,
      getBounds: () => bounds,
    };

    // Advance simulation clock and set up two factions with custom relation & settlement
    clock.setPaused(false);
    clock.advance(0.25); // 5 ticks
    const humans = fm.createFaction('human');
    const elves = fm.createFaction('elf');
    fm.setRelation(humans.id, elves.id, 'allied');

    const outpost = sm.foundSettlement(humans.id, 'human', 10, 21, 10, worldIface, spawner);
    const cottageRes = sm.queueValidatedBuilding(
      outpost.id,
      'cottage',
      22,
      20,
      10,
      worldIface,
      fm,
    );
    expect(cottageRes.job).not.toBeNull();

    // Let worker place blocks on town_hall & record fluid + waypoint + entity command
    const entities = spawner.registry.getAll();
    const worker = entities.find((e) => e.role === 'worker')!;
    const guard = entities.find((e) => e.role === 'guard')!;
    worker.x = outpost.buildQueue[0].originX + 0.5;
    worker.z = outpost.buildQueue[0].originZ + 0.5;
    worker.y = 21;
    worker.stateTimer = 0;

    guard.order = { type: 'move', x: 30, y: 21, z: 12 };

    const env: EntityEnvironment = {
      getVoxel,
      setVoxel: setVoxelFromSim,
      sampleColumnInfo: (): ColumnDiagnosticInfo => ({
        surfaceY: 20,
        biome: 'plains',
        temperature: 0.55,
        humidity: 0.55,
      }),
      getBounds: () => bounds,
      getSeaLevel: () => 8,
      getTimeOfDay: () => 0.45,
      getAllEntities: () => spawner.registry.getAll(),
      nextRandom: () => spawner.nextRandom(),
      factionManager: fm,
      settlementManager: sm,
      spellSystem: spells,
    };

    updateCitizenBehavior(worker, 0.2, env);
    expect(outpost.buildQueue[0].placedCount).toBe(1);

    setVoxelFromSim(-15, 22, -15, VoxelId.Water);
    fluidSim.notifyBlockChanged(-15, 22, -15, VoxelId.Air, VoxelId.Water, {
      getVoxel,
      setVoxelFromSimulation: setVoxelFromSim,
      getBounds: () => bounds,
    });
    spells.addWaypoint(30, 21, 12, '#38bdf8');

    const record: SavedWorldRecordV2 = {
      formatVersion: SAVE_FORMAT_VERSION,
      id: 'save-roundtrip-1',
      name: 'Aurelia Live',
      seed: cfg.seed,
      createdAt: 1000,
      updatedAt: 2000,
      config: cfg,
      edits: editStore.serialize(),
      simulation: {
        clock: clock.serialize(),
        timeOfDay: 0.62,
        autoDayNight: true,
        worldRules: createDefaultWorldRules(),
        factions: fm.serialize(),
        settlements: sm.serialize(),
        entities: spawner.serialize(),
        fluids: fluidSim.serialize(),
        magic: spells.serialize(),
      },
    };

    // Export to portable JSON string and import back cleanly
    const json = serializeWorldExportJson(record);
    const loaded = parseAndValidateWorldJson(json);

    expect(loaded.formatVersion).toBe(2);
    expect(loaded.simulation).not.toBeNull();

    const summary = summarizeSavedWorld(loaded);
    expect(summary.entityCount).toBe(spawner.registry.getCount());
    expect(summary.settlementCount).toBe(1);
    expect(summary.worldTicks).toBe(clock.getTickCount());

    // Restore into brand new isolated subsystems
    const editStore2 = new VoxelEditStore();
    const fluidSim2 = new FluidSimulator();
    const clock2 = new SimulationClock(20, 120);
    const fm2 = new FactionManager();
    const sm2 = new SettlementManager();
    const spawner2 = new SpawnManager('different-initial-seed');
    const spells2 = new SpellSystem();

    editStore2.deserialize(loaded.edits);
    const sim = loaded.simulation!;
    clock2.restore(sim.clock);
    fm2.deserialize(sim.factions);
    sm2.deserialize(sim.settlements);
    spawner2.deserialize(sim.entities);
    fluidSim2.deserialize(sim.fluids);
    spells2.deserialize(sim.magic);

    // Verify exact fidelity without replacement population
    expect(clock2.getTickCount()).toBe(clock.getTickCount());
    expect(fm2.getCount()).toBe(2);
    expect(fm2.getRelation(humans.id, elves.id)).toBe('allied');
    expect(fm2.get(humans.id)!.reserved.wood).toBe(8);
    expect(fm2.get(humans.id)!.reserved.stone).toBe(4);
    expect(sm2.getCount()).toBe(1);
    expect(sm2.get(outpost.id)!.buildQueue.length).toBe(2);
    expect(sm2.get(outpost.id)!.buildQueue[0].placedCount).toBe(1);
    expect(sm2.getRegisteredSites().length).toBe(2);
    expect(spawner2.registry.getCount()).toBe(4); // No replacement founders added!
    expect(spawner2.registry.get(guard.id)!.order).toEqual({
      type: 'move',
      x: 30,
      y: 21,
      z: 12,
    });
    expect(fluidSim2.getActiveCount()).toBeGreaterThan(0);
    expect(spells2.waypoints.length).toBe(1);

    // Continue simulation after restore cleanly
    const worker2 = spawner2.registry.get(worker.id)!;
    worker2.stateTimer = 0;
    const restoredOutpost = sm2.get(outpost.id)!;
    const beforePlaced = restoredOutpost.buildQueue[0].placedCount;
    const env2: EntityEnvironment = {
      ...env,
      getVoxel: (wx, wy, wz) => {
        const edited = editStore2.getVoxel(wx, wy, wz, cfg.chunkSize);
        if (edited !== undefined) return edited;
        if (wy <= 0) return VoxelId.Bedrock;
        if (wy < 20) return VoxelId.Stone;
        if (wy === 20) return VoxelId.Grass;
        return VoxelId.Air;
      },
      setVoxel: (wx, wy, wz, id) => {
        editStore2.setVoxel(wx, wy, wz, id, cfg.chunkSize);
        return true;
      },
      getAllEntities: () => spawner2.registry.getAll(),
      nextRandom: () => spawner2.nextRandom(),
      factionManager: fm2,
      settlementManager: sm2,
      spellSystem: spells2,
    };
    updateCitizenBehavior(worker2, 0.2, env2);
    expect(restoredOutpost.buildQueue[0].placedCount).toBeGreaterThan(beforePlaced);
  });

  it('migrates legacy v1 JSON & IndexedDB records into v2 cleanly', () => {
    const cfg = createDefaultWorldConfig();
    const v1Json = JSON.stringify({
      format: 'voxel-world-engine',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      config: cfg,
      edits: [{ key: '0,1,0', entries: [[5, VoxelId.Stone]] }],
    });

    const migrated = parseAndValidateWorldJson(v1Json);
    expect(migrated.formatVersion).toBe(2);
    expect(migrated.migratedFromVersion).toBe(1);
    expect(migrated.simulation).toBeNull();
    expect(migrated.edits.length).toBe(1);
  });

  it('rejects corrupted saves, out-of-range edit indices, invalid configs, and future versions', () => {
    const cfg = createDefaultWorldConfig();
    expect(() => parseAndValidateWorldJson('{not json')).toThrow(/failed to parse/i);

    expect(() =>
      validateAndMigrateWorldRecord({
        formatVersion: 99,
        config: cfg,
        edits: [],
      }),
    ).toThrow(/Unsupported save version/i);

    expect(() =>
      validateAndMigrateWorldRecord({
        formatVersion: 2,
        config: cfg,
        edits: [{ key: '0,0,0', entries: [[999999, VoxelId.Stone]] }],
        simulation: null,
      }),
    ).toThrow(/out-of-range voxel edit/i);

    expect(() =>
      validateAndMigrateWorldRecord({
        formatVersion: 2,
        config: { ...cfg, chunkSize: 13 }, // invalid chunkSize
        edits: [],
        simulation: null,
      }),
    ).toThrow(/Corrupted save config/i);
  });
});
