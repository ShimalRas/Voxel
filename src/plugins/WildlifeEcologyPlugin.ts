import { syncLegacyEntity } from '../modules/ecology/LegacyEntityAdapter';
import type { FactionManager } from '../engine/civilization/FactionManager';
import type { SettlementManager } from '../engine/civilization/SettlementManager';
import { ENTITY_SPECIES } from '../engine/entities/EntitySpecies';
import { SpawnManager, type SerializedSpawnState } from '../engine/entities/SpawnManager';
import type { SpellSystem } from '../engine/magic/SpellSystem';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import { VoxelId } from '../types/voxel';
import type { WorldConfig } from '../types/world';
import type { SystemPhase } from '../engine/core/SystemScheduler';

const WILDLIFE_KINDS = ['deer', 'sheep', 'wolf', 'crab', 'bird', 'wisp', 'explorer'] as const;

export interface CivilizationPluginService {
  factionManager: FactionManager;
  settlementManager: SettlementManager;
}

/**
 * Manages autonomous wildlife ecology, biome seeding, EntityWorld spatial index sync,
 * and entity snapshot serialization.
 */
export class WildlifeEcologyPlugin implements EnginePlugin<Record<string, unknown>, SerializedSpawnState> {
  readonly id = 'ecology:wildlife';
  readonly version = '0.3.0';
  readonly dependencies = ['core:standard-materials'];

  private spawnManager = new SpawnManager();
  private unsubscribeRegistry: (() => void) | null = null;
  private restored = false;

  constructor(private readonly policy: {
    initialPopulation?: number; phase?: SystemPhase; dependencies?: readonly string[];
  } = {}) {}

  initialize(ctx: EnginePluginContext): void {
    this.spawnManager = new SpawnManager(ctx.getConfig().seed);
    ctx.registerPluginService(this.id, this.spawnManager);
    this.unsubscribeRegistry = this.spawnManager.registry.subscribe((kind, entity) => {
      if (kind === 'created') syncLegacyEntity(ctx.entities, entity);
      else ctx.entities.removeEntity(entity.id);
    });
    ctx.events.on('entity.removed', ({ id }) => this.spawnManager.registry.unregister(id), this.id);

    for (const kind of WILDLIFE_KINDS) {
      const def = ENTITY_SPECIES[kind];
      ctx.registries.entities.register(`ecology:${kind}`, {
        name: def.name,
        category: def.diet,
      });
    }

    ctx.scheduler.register({
      id: 'ecology:wildlife-step',
      phase: this.policy.phase ?? 'movement',
      dependencies: this.policy.dependencies,
      frequencyHz: 20,
      ownerId: this.id,
      update: ({ effectiveDt }) => {
        const civ = ctx.getPluginService<CivilizationPluginService>('fantasy:civilization');
        const magic = ctx.getPluginService<SpellSystem>('fantasy:magic');

        this.spawnManager.step(effectiveDt, {
          getVoxel: (wx, wy, wz) => {
            const loaded = ctx.chunkManager.getVoxel(wx, wy, wz);
            if (loaded !== undefined) return loaded;
            const res = ctx.worldData.readVoxel(wx, wy, wz, { allowProceduralFallback: true });
            return res.voxelId ?? VoxelId.Air;
          },
          setVoxel: (wx, wy, wz, id) => Boolean(ctx.worldData.writeVoxel(wx, wy, wz, id)),
          sampleColumnInfo: (wx, wz) =>
            ctx.worldData.sampleColumn(wx, wz) ?? ctx.worldData.getGenerator().sampleColumnInfo(wx, wz),
          getBounds: () => ctx.worldData.getBounds(),
          getSeaLevel: () => ctx.getConfig().seaLevel,
          getTimeOfDay: () => ctx.getTimeOfDay(),
          factionManager: civ?.factionManager,
          settlementManager: civ?.settlementManager,
          spellSystem: magic,
          onDamagePopup: (popup) => magic?.addDamagePopup(popup),
          queryEntities: (x, z, radius) => ctx.entities.spatialIndex.queryRadius(x, z, radius)
            .sort((a, b) => this.spawnManager.registry.getInsertionOrder(a) - this.spawnManager.registry.getInsertionOrder(b))
            .map((id) => this.spawnManager.registry.get(id)!)
            .filter(Boolean),
          onEntityUpdated: (entity) => syncLegacyEntity(ctx.entities, entity),
        });

      },
    });
    ctx.scheduler.register({
      id: 'ecology:entity-sync', phase: 'cleanup', frequencyHz: 20, ownerId: this.id,
      update: () => {
        // Position/health projection after movement AND spells. Removals are event-driven.
        for (const entity of this.spawnManager.registry.getAll()) syncLegacyEntity(ctx.entities, entity);
      },
    });
  }

  onWorldCreated(ctx: EnginePluginContext, worldConfig: WorldConfig): void {
    this.spawnManager.reset(worldConfig.seed);
    const spawnRadius = Math.min(88, Math.max(28, worldConfig.worldWidth * 0.35));
    this.spawnManager.populateBiomeWildlife(
      0,
      0,
      spawnRadius,
      this.policy.initialPopulation ?? 16,
      (wx, wz) => ctx.worldData.getGenerator().sampleColumnInfo(wx, wz),
      worldConfig.seaLevel,
      ctx.worldData.getBounds(),
    );
    for (const ent of this.spawnManager.registry.getAll()) {
      syncLegacyEntity(ctx.entities, ent);
    }
  }

  onWorldLoaded(ctx: EnginePluginContext): void {
    if (!this.restored) this.spawnManager.reset(ctx.getConfig().seed);
    for (const ent of this.spawnManager.registry.getAll()) {
      if (!ent.dead) syncLegacyEntity(ctx.entities, ent);
    }
  }

  serialize(): SerializedSpawnState {
    return this.spawnManager.serialize();
  }

  deserialize(state: SerializedSpawnState, ctx: EnginePluginContext): void {
    this.restored = true;
    this.spawnManager.deserialize(state);
    for (const ent of this.spawnManager.registry.getAll()) {
      if (!ent.dead) syncLegacyEntity(ctx.entities, ent);
    }
  }

  dispose(ctx: EnginePluginContext): void {
    this.spawnManager.registry.clear();
    this.unsubscribeRegistry?.();
    this.unsubscribeRegistry = null;
    ctx.events.offOwner(this.id);
  }

  onWorldDisposed(): void {
    this.restored = false;
    this.spawnManager.registry.clear();
  }
}
