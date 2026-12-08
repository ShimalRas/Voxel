import { syncLegacyEntity } from '../../modules/ecology/LegacyEntityAdapter';
import { accepted, rejected, type CommandResult } from '../../engine/core/CommandResult';
import { createEngineRuntime, type EngineRuntime, type EngineRuntimeOptions } from '../../engine/core/EngineRuntime';
import { commandNearbyDragons } from '../../engine/entities/behaviors/CitizenBehavior';
import { ENTITY_SPECIES } from '../../engine/entities/EntitySpecies';
import type { SpawnManager, SpawnEntityOptions } from '../../engine/entities/SpawnManager';
import type { SpellSystem } from '../../engine/magic/SpellSystem';
import { SPELL_DEFINITIONS } from '../../engine/magic/SpellDefinitions';
import { RACE_DEFINITIONS } from '../../engine/civilization/RaceDefinitions';
import { createFantasySandboxPlugins, type FantasySimulationPolicy } from '../../plugins/FantasySandboxPack';
import type { CivilizationPluginService } from '../../plugins/WildlifeEcologyPlugin';
import type { GodModeService } from '../../plugins/GodModePlugin';
import type { BuildingType, DiplomaticStatus, RaceId } from '../../types/civilization';
import type { EntityKind, EntityOrder, WorldEntity } from '../../types/entity';
import type { GodPowerId, SpellId } from '../../types/magic';
import { VoxelId } from '../../types/voxel';
import type { CommandReceipt, FantasyCommand, FantasyCommandService, WorldPoint } from './contracts';

/** Owns no simulation state. Adapts plugin-owned legacy models to public app commands/snapshots. */
export class FantasyApplicationServices {
  constructor(private readonly runtime: EngineRuntime) {}

  private get spawner(): SpawnManager {
    const service = this.runtime.plugins.getService<SpawnManager>('ecology:wildlife');
    if (!service) throw new Error('Fantasy wildlife plugin is unavailable.');
    return service;
  }
  private get civilization(): CivilizationPluginService {
    const service = this.runtime.plugins.getService<CivilizationPluginService>('fantasy:civilization');
    if (!service) throw new Error('Fantasy civilization plugin is unavailable.');
    return service;
  }
  private get magic(): SpellSystem {
    const service = this.runtime.plugins.getService<SpellSystem>('fantasy:magic');
    if (!service) throw new Error('Fantasy magic plugin is unavailable.');
    return service;
  }

  private guard<T>(work: () => CommandResult<T>): CommandResult<T> {
    if (this.runtime.isDisposed()) return rejected('rejected', 'Runtime has been disposed.');
    for (const id of ['ecology:wildlife', 'fantasy:civilization', 'fantasy:magic']) {
      if (!this.runtime.plugins.getService(id)) return rejected('missing-capability', `Required plugin ${id} is unavailable.`);
    }
    return work();
  }

  private validPoint(value: unknown): value is WorldPoint {
    if (!value || typeof value !== 'object') return false;
    const point = value as WorldPoint;
    const bounds = this.runtime.worldData.getBounds();
    return [point.x, point.y, point.z].every(Number.isFinite) &&
      point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY &&
      point.y <= bounds.maxY && point.z >= bounds.minZ && point.z <= bounds.maxZ;
  }

  private world() {
    return {
      getVoxel: (x: number, y: number, z: number) => this.runtime.worldData.readVoxel(x, y, z).voxelId ?? undefined,
      setVoxelFromSimulation: (x: number, y: number, z: number, id: number) =>
        this.runtime.chunkManager.setVoxelFromSimulation(x, y, z, id),
      sampleSurfaceY: (x: number, z: number) =>
        this.runtime.worldQuery.getSurfaceHeight(x, z).surfaceY ?? this.runtime.getConfig().seaLevel,
      getSeaLevel: () => this.runtime.getConfig().seaLevel,
      getBounds: () => this.runtime.worldData.getBounds(),
    };
  }

  private environment() {
    return {
      ...this.world(),
      sampleColumnInfo: (x: number, z: number) => this.runtime.worldData.getGenerator().sampleColumnInfo(x, z),
      getTimeOfDay: () => this.runtime.getTimeOfDay(),
      getAllEntities: () => this.spawner.registry.getAll(),
      nextRandom: () => this.spawner.nextRandom(),
      factionManager: this.civilization.factionManager,
      settlementManager: this.civilization.settlementManager,
      spellSystem: this.magic,
    };
  }

  readonly entities = {
    get: (id: string): WorldEntity | undefined => {
      const entity = this.spawner.registry.get(id);
      return entity ? structuredClone(entity) : undefined;
    },
    list: (): WorldEntity[] => structuredClone(this.spawner.registry.getAll()),
    count: (): number => this.spawner.registry.getCount(),
    queryRadius: (x: number, z: number, radius: number): WorldEntity[] =>
      this.runtime.entities.queryRadius(x, z, radius)
        .map((record) => this.entities.get(record.id)).filter((entity): entity is WorldEntity => Boolean(entity)),
    rename: (id: string, name: string): CommandResult<WorldEntity> => this.guard(() => {
      const entity = this.spawner.registry.get(id);
      if (!entity) return rejected('invalid-entity', 'Entity was not found.');
      if (!name.trim()) return rejected('rejected', 'Entity name cannot be empty.');
      entity.name = name.trim();
      syncLegacyEntity(this.runtime.entities, entity);
      this.runtime.events.emitCustom('fantasy:entity.updated', { id, action: 'rename' });
      return accepted(structuredClone(entity), `Renamed ${entity.name}.`);
    }),
    remove: (id: string): CommandResult<string> => this.guard(() => {
      if (!this.spawner.registry.get(id)) return rejected('invalid-entity', 'Entity was not found.');
      this.spawner.registry.unregister(id);
      return accepted(id, 'Entity despawned.');
    }),
    clear: (): CommandResult<number> => this.guard(() => {
      const count = this.spawner.registry.getCount();
      this.spawner.registry.clear();
      return accepted(count, `Removed ${count} entities.`);
    }),
    spawn: (kind: EntityKind, point: WorldPoint, options: SpawnEntityOptions = {}): CommandResult<WorldEntity> => this.guard(() => {
      if (!Object.prototype.hasOwnProperty.call(ENTITY_SPECIES, kind)) return rejected('missing-capability', 'Species is not registered.');
      if (!this.validPoint(point)) return rejected('invalid-target', 'Spawn position is outside the world.');
      if (Object.prototype.hasOwnProperty.call(RACE_DEFINITIONS, kind) && options.factionId === undefined) {
        options = { ...options, factionId: this.civilization.factionManager.getOrCreateRaceFaction(kind as RaceId).id };
      }
      const entity = this.spawner.spawnEntity(kind, point.x, point.y, point.z, undefined, options);
      return entity ? accepted(structuredClone(entity), `Spawned ${entity.name}.`)
        : rejected('unavailable-resource', 'The active entity limit has been reached.');
    }),
    spawnAtPlacement: (kind: EntityKind, point: WorldPoint): CommandResult<WorldEntity> => {
      const dragon = kind === 'fire_dragon' || kind === 'frost_dragon' || kind === 'crystal_dragon';
      const offset = kind === 'bird' || dragon ? 10 : kind === 'wisp' ? 1.5 : 0;
      return this.entities.spawn(kind, { x: point.x + 0.5, y: point.y + offset, z: point.z + 0.5 });
    },
    populate: (x: number, z: number, count = 16): CommandResult<number> => this.guard(() => {
      if (![x, z].every(Number.isFinite) || !Number.isInteger(count) || count < 0 || count > 120) {
        return rejected('invalid-target', 'Invalid wildlife population request.');
      }
      const added = this.spawner.populateBiomeWildlife(x, z, 56, count,
        (wx, wz) => this.runtime.worldData.getGenerator().sampleColumnInfo(wx, wz),
        this.runtime.getConfig().seaLevel, this.runtime.worldData.getBounds());
      return accepted(added, `Added ${added} wildlife.`);
    }),
  };

  readonly factions = {
    list: () => structuredClone(this.civilization.factionManager.getAll()),
    get: (id: string) => {
      const faction = this.civilization.factionManager.get(id);
      return faction ? structuredClone(faction) : undefined;
    },
    create: (race: RaceId, name?: string) => this.guard(() => {
      if (!Object.prototype.hasOwnProperty.call(RACE_DEFINITIONS, race)) return rejected('missing-capability', 'Unknown Fantasy race.');
      return accepted(structuredClone(this.civilization.factionManager.createFaction(race, name)), 'Faction created.');
    }),
    members: (id: string) => this.entities.list().filter((entity) => entity.factionId === id),
    setRelation: (a: string, b: string, status: DiplomaticStatus): CommandResult<string> => this.guard(() => {
      if (!this.civilization.factionManager.get(a) || !this.civilization.factionManager.get(b) || a === b) {
        return rejected('invalid-target', 'Choose two existing, different factions.');
      }
      if (!['allied', 'neutral', 'hostile'].includes(status)) return rejected('unsupported-action', 'Unknown diplomatic relationship.');
      this.civilization.factionManager.setRelation(a, b, status);
      return accepted(status, 'Faction relationship updated.');
    }),
  };

  readonly settlements = {
    list: () => structuredClone(this.civilization.settlementManager.getAll()),
    get: (id: string) => {
      const settlement = this.civilization.settlementManager.get(id);
      return settlement ? structuredClone(settlement) : undefined;
    },
    requestBuilding: (id: string, kind: BuildingType, point: WorldPoint) => this.guard(() => {
      if (!this.validPoint(point)) return rejected('invalid-target', 'Building position is outside the world.');
      if (!['town_hall', 'cottage', 'watchtower', 'forge', 'shrine'].includes(kind)) return rejected('unsupported-action', 'Unknown building.');
      if (!this.civilization.settlementManager.get(id)) return rejected('invalid-target', 'Settlement was not found.');
      const result = this.civilization.settlementManager.queueValidatedBuilding(id, kind,
        point.x, point.y, point.z, this.world(), this.civilization.factionManager);
      return result.job ? accepted(structuredClone(result.job), `Queued ${kind} at (${point.x}, ${point.z}).`)
        : rejected(/resource|material/i.test(result.reason ?? '') ? 'unavailable-resource' : 'invalid-target',
          `Cannot build ${kind}: ${result.reason ?? 'invalid site'}`);
    }),
    cancelBuilding: (settlementId: string, jobId: string): CommandResult<string> => this.guard(() => {
      const removed = this.civilization.settlementManager.cancelBuildingJob(settlementId, jobId,
        this.civilization.factionManager, this.spawner);
      return removed ? accepted(jobId, 'Construction cancelled; unused reservations released.')
        : rejected('invalid-target', 'Construction job was not found.');
    }),
    found: (race: RaceId, point: WorldPoint) => this.abilities.invokePower(`found_${race}` as GodPowerId, point),
  };

  readonly abilities = {
    invokePower: (power: GodPowerId, point: WorldPoint): CommandResult<string> => this.guard(() => {
      if (!this.validPoint(point)) return rejected('invalid-target', 'Ability target is outside the world.');
      const god = this.runtime.plugins.getService<GodModeService>('fantasy:god-mode');
      if (!god) return rejected('missing-capability', 'God powers are unavailable.');
      const message = god.invokePower(power, point.x, point.y, point.z);
      return accepted(message, message);
    }),
    definitions: () => structuredClone(Object.values(SPELL_DEFINITIONS)),
    cast: (spell: SpellId, casterId: string, target: WorldPoint): CommandResult<string> => this.guard(() => {
      const caster = this.spawner.registry.get(casterId);
      if (!caster || caster.dead) return rejected('invalid-entity', 'Caster is unavailable.');
      const definition = SPELL_DEFINITIONS[spell];
      if (!definition || !this.validPoint(target)) return rejected('invalid-target', 'Invalid spell or target.');
      if (caster.maxMana <= 0) return rejected('missing-capability', 'Entity cannot cast spells.');
      if (caster.mana < definition.manaCost || caster.spellCooldown > 0) return rejected('unavailable-resource', 'Mana or spell cooldown is unavailable.');
      caster.mana -= definition.manaCost;
      caster.spellCooldown = definition.cooldown;
      this.magic.castSpell(spell, caster.x, caster.y + 1, caster.z, target.x, target.y, target.z,
        caster.id, caster.factionId, this.world(), this.spawner.registry.getAll(),
        (kind, x, y, z, options) => this.spawner.spawnEntity(kind, x, y, z, undefined, options),
        this.civilization.factionManager);
      this.runtime.events.emitCustom('fantasy:ability.activated', { spell, casterId, target: { ...target } });
      return accepted(spell, `Cast ${definition.name}.`);
    }),
    effects: () => structuredClone({
      projectiles: this.magic.projectiles, bursts: this.magic.bursts, lightningBolts: this.magic.lightningBolts,
      waypoints: this.magic.waypoints, damagePopups: this.magic.damagePopups,
    }),
  };

  readonly commands: FantasyCommandService = {
    execute: (command) => this.execute(command),
    terrain: (ids, target) => this.guard(() => {
      const harvestableIds: readonly number[] = [VoxelId.Wood, VoxelId.PineWood, VoxelId.BirchWood, VoxelId.Stone,
        VoxelId.CoalOre, VoxelId.IronOre, VoxelId.GlowCrystal];
      const harvestable = harvestableIds.includes(target.voxelId);
      const units = [...new Set(ids)].map((id) => this.entities.get(id));
      if (!units.length || units.some((entity) => !entity || entity.dead)) return rejected('invalid-entity', 'Selection contains unavailable entities.');
      // Validate formation destinations before applying any orders.
      const orders = units.map((unit, i): FantasyCommand => {
        if (harvestable && unit!.role === 'worker') return { type: 'gather', entityIds: [unit!.id], target: target.voxel };
        const angle = units.length > 1 ? i / units.length * Math.PI * 2 : 0;
        const spread = units.length > 1 ? 1.4 : 0;
        return { type: 'move', entityIds: [unit!.id], target: {
          x: target.placement.x + 0.5 + Math.cos(angle) * spread,
          y: target.placement.y, z: target.placement.z + 0.5 + Math.sin(angle) * spread,
        } };
      });
      if (orders.some((order) => 'target' in order && !this.validPoint(order.target))) return rejected('invalid-target', 'Formation extends outside the world.');
      const receipt: CommandReceipt = { affectedIds: [], ralliedDragons: 0 };
      for (const order of orders) {
        const result = this.execute(order);
        if (result.status !== 'accepted') return result;
        receipt.affectedIds.push(...result.value.affectedIds);
        receipt.ralliedDragons += result.value.ralliedDragons;
      }
      return accepted(receipt, `Ordered ${receipt.affectedIds.length} unit(s) to ${harvestable ? 'gather/move' : 'move'}.`);
    }),
  };

  private execute(command: FantasyCommand): CommandResult<CommandReceipt> {
    return this.guard(() => {
      if (!command || !Array.isArray(command.entityIds) || command.entityIds.some((id) => typeof id !== 'string' || !id)) {
        return rejected('invalid-entity', 'Commands require an array of entity identifiers.');
      }
      const ids = [...new Set(command.entityIds)];
      const units = ids.map((id) => this.spawner.registry.get(id));
      if (command.type !== 'build' && (!units.length || units.some((entity) => !entity || entity.dead))) {
        return rejected('invalid-entity', 'Command contains unavailable entities.');
      }
      const alive = units.filter((entity): entity is WorldEntity => Boolean(entity && !entity.dead));
      let ralliedDragons = 0;
      if (command.type === 'build') {
        if (units.some((entity) => !entity || entity.dead)) return rejected('invalid-entity', 'Command contains unavailable entities.');
        const worker = alive.find((entity) => entity.settlementId);
        const settlementId = worker?.settlementId ?? this.civilization.settlementManager.getAll()[0]?.id;
        if (!settlementId) return rejected('missing-capability', 'No settlement is available.');
        const result = this.settlements.requestBuilding(settlementId, command.buildingType, command.target);
        if (result.status !== 'accepted') return result;
        if (worker) {
          worker.role = 'worker';
          worker.order = { type: 'build', settlementId, jobId: result.value.id };
        }
        return accepted({ affectedIds: worker ? [worker.id] : [], ralliedDragons }, result.message);
      }
      if ('target' in command && !this.validPoint(command.target)) return rejected('invalid-target', 'Command target is outside the world.');
      if (command.type === 'attack') {
        const target = this.spawner.registry.get(command.targetId);
        if (!target || target.dead || ids.includes(target.id)) return rejected('invalid-target', 'Attack target is unavailable or selected.');
      }
      if (command.type === 'gather' && alive.some((entity) => entity.role !== 'worker')) {
        return rejected('missing-capability', 'Gather requires workers.');
      }
      if (command.type === 'stance' && !['aggressive', 'defensive', 'passive'].includes(command.stance)) {
        return rejected('unsupported-action', 'Unknown stance.');
      }
      for (const entity of alive) {
        let order: EntityOrder | null = null;
        switch (command.type) {
          case 'move': order = { type: 'move', ...command.target }; break;
          case 'attack': order = { type: 'attack', targetId: command.targetId }; break;
          case 'gather': order = { type: 'gather', ...command.target }; break;
          case 'stance': entity.stance = command.stance; break;
          case 'cancel-order': case 'clear-orders': entity.order = null; entity.targetEntityId = null; break;
          default: return rejected('unsupported-action', 'Unsupported command.');
        }
        if (order) {
          entity.order = order;
          if (entity.kind === 'dragonoid' && (order.type === 'move' || order.type === 'attack')) {
            ralliedDragons += commandNearbyDragons(entity, order, this.environment(), order.type === 'attack' ? 40 : 36);
          }
        }
        syncLegacyEntity(this.runtime.entities, entity);
      }
      if (command.type === 'move') this.magic.addWaypoint(command.target.x, command.target.y, command.target.z, '#38bdf8');
      if (command.type === 'attack') {
        const target = this.spawner.registry.get(command.targetId)!;
        this.magic.addWaypoint(target.x, target.y + 0.1, target.z, '#ef4444');
      }
      const receipt = { affectedIds: ids, ralliedDragons };
      this.runtime.events.emitCustom('fantasy:command.accepted', { command: structuredClone(command), receipt });
      return accepted(receipt, `Ordered ${ids.length} unit(s): ${command.type}.`);
    });
  }

  readonly simulation = {
    play: () => this.runtime.start(), pause: () => this.runtime.pause(), resume: () => this.runtime.resume(),
    step: () => this.runtime.step(), setSpeed: (speed: number) => this.runtime.setSpeed(speed),
    snapshot: () => ({ ...this.runtime.getSnapshot(), paused: this.runtime.clock.isPaused(),
      requestedSpeed: this.runtime.clock.getSpeedMultiplier(), calendar: this.runtime.clock.getCalendar(),
      daylight: this.runtime.getTimeOfDay(), autoDayNight: this.runtime.isAutoDayNight(),
      backlogSeconds: this.runtime.clock.getAccumulatorSeconds(), droppedSeconds: this.runtime.clock.getDroppedTimeSeconds() }),
  };

  readonly persistence = {
    save: (options?: { id?: string; name?: string }) => this.runtime.saveWorld(options),
    load: (record: unknown) => this.runtime.loadWorld(record),
  };

  readonly diagnostics = { snapshot: () => this.runtime.getSnapshot() };
}

export function createFantasyApplication(options: Omit<EngineRuntimeOptions, 'plugins'> & {
  policy?: Partial<FantasySimulationPolicy>;
}) {
  const runtime = createEngineRuntime({ ...options, plugins: createFantasySandboxPlugins(options.policy) });
  const services = new FantasyApplicationServices(runtime);
  runtime.plugins.registerService('fantasy:application', services);
  return { runtime, services };
}
