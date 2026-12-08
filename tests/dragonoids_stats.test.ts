import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { FactionManager } from '../src/engine/civilization/FactionManager';
import { SettlementManager } from '../src/engine/civilization/SettlementManager';
import { getWorldBounds } from '../src/engine/coordinates/Coordinates';
import { damageEntity } from '../src/engine/entities/behaviors/BehaviorUtils';
import type { EntityEnvironment } from '../src/engine/entities/behaviors/BehaviorUtils';
import { isEnemyOfCitizen, updateCitizenBehavior } from '../src/engine/entities/behaviors/CitizenBehavior';
import { isDragonKin, updateDragonBehavior } from '../src/engine/entities/behaviors/DragonBehavior';
import { ENTITY_SPECIES } from '../src/engine/entities/EntitySpecies';
import { grantEntityXp } from '../src/engine/entities/EntityStats';
import { SpawnManager } from '../src/engine/entities/SpawnManager';
import type { ColumnDiagnosticInfo } from '../src/engine/generation/WorldGenerator';
import { applyGodPower } from '../src/engine/godmode/GodPowers';
import { SpellSystem } from '../src/engine/magic/SpellSystem';
import { parseAndValidateWorldJson, serializeWorldExportJson } from '../src/engine/persistence/WorldStorage';
import { createDefaultWorldRules, SAVE_FORMAT_VERSION, type SavedWorldRecordV2 } from '../src/types/persistence';
import type { DamagePopup } from '../src/types/entity';
import { VoxelId } from '../src/types/voxel';

function createFlatTestWorld(floorY = 20) {
  const cfg = createDefaultWorldConfig();
  cfg.worldWidth = 128;
  cfg.worldLength = 128;
  cfg.worldHeight = 64;
  const bounds = getWorldBounds(cfg);
  const voxels = new Map<string, number>();

  const getVoxel = (wx: number, wy: number, wz: number): number => {
    const key = `${Math.floor(wx)},${Math.floor(wy)},${Math.floor(wz)}`;
    const ov = voxels.get(key);
    if (ov !== undefined) return ov;
    if (wy <= 0) return VoxelId.Bedrock;
    if (wy < floorY) return VoxelId.Stone;
    if (wy === floorY) return VoxelId.Grass;
    return VoxelId.Air;
  };

  const setVoxel = (wx: number, wy: number, wz: number, id: number): boolean => {
    voxels.set(`${Math.floor(wx)},${Math.floor(wy)},${Math.floor(wz)}`, id);
    return true;
  };

  return { cfg, bounds, voxels, getVoxel, setVoxel };
}

describe('Dragonoids, Dragon Kinship, Damage Values, Stat Sheets & Civilized Behaviors', () => {
  it('makes Dragonoids significantly stronger than Human, Elf, Orc, and Dwarf races with fire resistance', () => {
    const mortalRaces = ['human', 'elf', 'orc', 'dwarf'] as const;
    const spawner = new SpawnManager('dragonoid-power');
    const dragonoid = spawner.spawnEntity('dragonoid', 0, 21, 0)!;

    expect(dragonoid.name.length).toBeGreaterThan(2);
    expect(dragonoid.stats.fireResistance).toBeGreaterThanOrEqual(0.7);
    expect(dragonoid.stats.defense).toBeGreaterThanOrEqual(24);

    for (const r of mortalRaces) {
      expect(ENTITY_SPECIES.dragonoid.maxHp).toBeGreaterThan(ENTITY_SPECIES[r].maxHp);
      expect(ENTITY_SPECIES.dragonoid.attackDamage).toBeGreaterThan(ENTITY_SPECIES[r].attackDamage);
    }
  });

  it('founds a Dragonoid citadel with a bonded guardian Dragon and enforces non-hostility', () => {
    const w = createFlatTestWorld(20);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('dragon-kin');
    const spells = new SpellSystem();

    const msg = applyGodPower('found_dragonoid', 0, 20, 0, {
      getVoxel: w.getVoxel,
      setVoxelFromSimulation: w.setVoxel,
      sampleSurfaceY: () => 20,
      getSeaLevel: () => 8,
      getBounds: () => w.bounds,
      factionManager: fm,
      settlementManager: sm,
      spawnManager: spawner,
      spellSystem: spells,
    });

    expect(msg).toContain('Dragonoid');
    const all = spawner.registry.getAll();
    const dragonoidGuard = all.find((e) => e.kind === 'dragonoid' && e.role === 'guard')!;
    const bondedDragon = all.find((e) => e.role === 'dragon')!;
    const wildDragon = spawner.spawnEntity('frost_dragon', 6, 30, 6)!;

    expect(dragonoidGuard).toBeDefined();
    expect(bondedDragon).toBeDefined();
    expect(bondedDragon.factionId).toBe(dragonoidGuard.factionId);

    const env: EntityEnvironment = {
      getVoxel: w.getVoxel,
      setVoxel: w.setVoxel,
      sampleColumnInfo: (): ColumnDiagnosticInfo => ({
        surfaceY: 20,
        biome: 'mountain',
        temperature: 0.5,
        humidity: 0.4,
      }),
      getBounds: () => w.bounds,
      getSeaLevel: () => 8,
      getTimeOfDay: () => 0.4,
      getAllEntities: () => spawner.registry.getAll(),
      nextRandom: () => spawner.nextRandom(),
      factionManager: fm,
      settlementManager: sm,
      spellSystem: spells,
      onDamagePopup: (p) => spells.addDamagePopup(p),
    };

    // Strict mutual non-hostility (both bonded and wild dragons!)
    expect(isEnemyOfCitizen(dragonoidGuard, wildDragon, env)).toBe(false);
    expect(isEnemyOfCitizen(dragonoidGuard, bondedDragon, env)).toBe(false);
    expect(isDragonKin(dragonoidGuard, wildDragon, env)).toBe(true);
    expect(isDragonKin(dragonoidGuard, bondedDragon, env)).toBe(true);

    // Wild dragon standing next to Dragonoid never targets it or scratches it
    wildDragon.x = dragonoidGuard.x;
    wildDragon.z = dragonoidGuard.z;
    wildDragon.y = dragonoidGuard.y + 4;
    updateDragonBehavior(wildDragon, 0.25, env);
    expect(wildDragon.targetEntityId).not.toBe(dragonoidGuard.id);
    expect(dragonoidGuard.hp).toBe(dragonoidGuard.maxHp);

    // Fireball cast by dragon or dragonoid deals ZERO friendly fire to each other
    const dragonHpBefore = bondedDragon.hp;
    const guardHpBefore = dragonoidGuard.hp;
    spells.applySpellImpact(
      'fireball',
      dragonoidGuard.x,
      dragonoidGuard.y,
      dragonoidGuard.z,
      bondedDragon.id,
      bondedDragon.factionId,
      { getVoxel: w.getVoxel, setVoxelFromSimulation: w.setVoxel, getBounds: () => w.bounds },
      spawner.registry.getAll(),
      (k, x, y, z, o) => spawner.spawnEntity(k, x, y, z, undefined, o),
      fm,
    );
    expect(dragonoidGuard.hp).toBe(guardHpBefore);
    expect(bondedDragon.hp).toBe(dragonHpBefore);
  });

  it('allows Dragonoids to rally & command nearby wild and bonded Dragons against enemies', () => {
    const w = createFlatTestWorld(20);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('dragon-cmd');
    const spells = new SpellSystem();

    const draconicFaction = fm.createFaction('dragonoid');
    const orcFaction = fm.createFaction('orc');

    const dragonoid = spawner.spawnEntity('dragonoid', 0, 21, 0, 0, {
      factionId: draconicFaction.id,
      role: 'guard',
    })!;
    const wildDragon = spawner.spawnEntity('fire_dragon', 8, 30, 8)!;
    const orc = spawner.spawnEntity('orc', 10, 21, 0, 0, {
      factionId: orcFaction.id,
      role: 'guard',
    })!;

    const env: EntityEnvironment = {
      getVoxel: w.getVoxel,
      setVoxel: w.setVoxel,
      sampleColumnInfo: (): ColumnDiagnosticInfo => ({
        surfaceY: 20,
        biome: 'mountain',
        temperature: 0.6,
        humidity: 0.3,
      }),
      getBounds: () => w.bounds,
      getSeaLevel: () => 8,
      getTimeOfDay: () => 0.4,
      getAllEntities: () => spawner.registry.getAll(),
      nextRandom: () => spawner.nextRandom(),
      factionManager: fm,
      settlementManager: sm,
      spellSystem: spells,
      onDamagePopup: (p) => spells.addDamagePopup(p),
    };

    // Dragonoid acquires hostile Orc target -> adopts & commands nearby Dragon to attack Orc!
    dragonoid.commandCooldown = 0;
    updateCitizenBehavior(dragonoid, 0.2, env);

    expect(wildDragon.factionId).toBe(draconicFaction.id);
    expect(wildDragon.order).toEqual({ type: 'attack', targetId: orc.id });

    // Stepping dragon executes attack against Orc
    wildDragon.x = orc.x;
    wildDragon.z = orc.z;
    wildDragon.y = orc.y + 4;
    wildDragon.spellCooldown = 0;
    updateDragonBehavior(wildDragon, 0.2, env);
    expect(wildDragon.targetEntityId).toBe(orc.id);
  });

  it('tracks damage values, popups, resistances, kills, XP level-ups, and persists Personal Stat Sheets', () => {
    const spawner = new SpawnManager('stats-test');
    const dragonoid = spawner.spawnEntity('dragonoid', 0, 21, 0)!;
    const orc = spawner.spawnEntity('orc', 1, 21, 0)!;
    const human = spawner.spawnEntity('human', 2, 21, 0)!;
    const popups: DamagePopup[] = [];

    // Fire resistance check: Dragonoid resists fire far more than Human
    const dRes = damageEntity(dragonoid, 50, 0, 0, {
      damageType: 'fire',
      onDamagePopup: (p) => popups.push(p),
    });
    const hRes = damageEntity(human, 50, 0, 0, {
      damageType: 'fire',
      onDamagePopup: (p) => popups.push(p),
    });
    expect(dRes.actualDamage).toBeLessThan(hRes.actualDamage);
    expect(popups.length).toBe(2);

    // Lethal strike records damageDealt, kills, XP, and level-up
    const prevAtk = dragonoid.stats.attackPower;
    orc.hp = 10;
    const killRes = damageEntity(dragonoid.hp > 0 ? orc : orc, 60, 0, 0, {
      attacker: dragonoid,
      damageType: 'physical',
      isCrit: true,
      onDamagePopup: (p) => popups.push(p),
    });
    expect(killRes.killed).toBe(true);
    expect(dragonoid.stats.kills).toBe(1);
    expect(dragonoid.stats.damageDealt).toBe(killRes.actualDamage);
    expect(popups[2].isCrit).toBe(true);

    const leveled = grantEntityXp(dragonoid, 120);
    expect(leveled).toBe(true);
    expect(dragonoid.level).toBeGreaterThanOrEqual(2);
    expect(dragonoid.stats.attackPower).toBeGreaterThan(prevAtk);

    // Full v2 persistence round-trip preserves custom name, level, stats & kills
    dragonoid.name = 'Lord Ignar Wyrmscale';
    const cfg = createDefaultWorldConfig();
    const record: SavedWorldRecordV2 = {
      formatVersion: SAVE_FORMAT_VERSION,
      id: 'stats-save-1',
      name: 'Stat Test World',
      seed: cfg.seed,
      createdAt: 1000,
      updatedAt: 2000,
      config: cfg,
      edits: [],
      simulation: {
        clock: { ticks: 10, totalSimTimeSeconds: 0.5, speedMultiplier: 1, paused: false, secondsPerGameDay: 120 },
        timeOfDay: 0.4,
        autoDayNight: false,
        worldRules: createDefaultWorldRules(),
        factions: { nextFactionNum: 1, factions: [] },
        settlements: { nextSettlementId: 1, nextJobId: 1, nextSiteId: 1, settlements: [], sites: [] },
        entities: spawner.serialize(),
        fluids: { fluidMeta: [], waterQueue: [], lavaQueue: [], fallingQueue: [] },
        magic: { nextId: 1, projectiles: [], bursts: [], lightningBolts: [], waypoints: [] },
      },
    };
    const roundTripped = parseAndValidateWorldJson(serializeWorldExportJson(record));
    const restoredSpawner = new SpawnManager('other');
    restoredSpawner.deserialize(roundTripped.simulation!.entities);
    const restoredDragonoid = restoredSpawner.registry.get(dragonoid.id)!;

    expect(restoredDragonoid.name).toBe('Lord Ignar Wyrmscale');
    expect(restoredDragonoid.level).toBe(dragonoid.level);
    expect(restoredDragonoid.stats.kills).toBe(1);
    expect(restoredDragonoid.stats.damageDealt).toBe(dragonoid.stats.damageDealt);
  });

  it('executes expanded civilized behaviors: worker haul deposit, wounded retreat, night rest, and guard rally', () => {
    const w = createFlatTestWorld(20);
    const fm = new FactionManager();
    const sm = new SettlementManager();
    const spawner = new SpawnManager('civ-behaviors');
    const faction = fm.createFaction('human');
    const town = sm.foundSettlement(faction.id, 'human', 0, 21, 0, {
      getVoxel: w.getVoxel,
      setVoxelFromSimulation: w.setVoxel,
      sampleSurfaceY: () => 20,
      getSeaLevel: () => 8,
      getBounds: () => w.bounds,
    }, spawner);

    // Clear starter buildQueue so worker uses haul/gather/rest loops directly
    town.buildQueue = [];

    const entities = spawner.registry.getAll();
    const workers = entities.filter((e) => e.role === 'worker');
    const worker = workers[0];
    const guard = entities.find((e) => e.role === 'guard')!;
    const mage = entities.find((e) => e.role === 'mage')!;

    let timeOfDay = 0.4;
    const env: EntityEnvironment = {
      getVoxel: w.getVoxel,
      setVoxel: w.setVoxel,
      sampleColumnInfo: (): ColumnDiagnosticInfo => ({
        surfaceY: 20,
        biome: 'plains',
        temperature: 0.55,
        humidity: 0.5,
      }),
      getBounds: () => w.bounds,
      getSeaLevel: () => 8,
      getTimeOfDay: () => timeOfDay,
      getAllEntities: () => spawner.registry.getAll(),
      nextRandom: () => spawner.nextRandom(),
      factionManager: fm,
      settlementManager: sm,
    };

    // 1) Worker carryResource -> haul -> deposit at town center
    const woodBefore = faction.stockpile.wood;
    worker.carryResource = { kind: 'wood', amount: 4 };
    worker.x = 12;
    worker.z = 0;
    updateCitizenBehavior(worker, 0.2, env);
    expect(worker.state).toBe('haul');

    worker.x = 1.0;
    worker.z = 0.5;
    updateCitizenBehavior(worker, 0.2, env);
    expect(faction.stockpile.wood).toBe(woodBefore + 4);
    expect(worker.carryResource).toBeNull();
    expect(worker.stats.resourcesGathered).toBe(4);

    // 2) Wounded unit retreats toward settlement center
    mage.x = 18;
    mage.z = 0;
    mage.hp = Math.max(1, mage.maxHp * 0.1);
    updateCitizenBehavior(mage, 0.2, env);
    expect(mage.state).toBe('retreat');

    // 3) Guard rallies toward a recently hurt nearby ally
    workers[1].hurtTimer = 0.3;
    workers[1].x = 10;
    workers[1].z = 10;
    guard.x = 0;
    guard.z = 0;
    updateCitizenBehavior(guard, 0.2, env);
    expect(guard.state).toBe('rally');

    // 4) Nighttime triggers rest state for tired/idle workers inside settlement
    timeOfDay = 0.92;
    worker.x = 1;
    worker.z = 1;
    worker.energy = 0.5;
    updateCitizenBehavior(worker, 0.2, env);
    expect(worker.state).toBe('rest');
  });
});
