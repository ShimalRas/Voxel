import type { FactionManager } from '../engine/civilization/FactionManager';
import type { SettlementManager } from '../engine/civilization/SettlementManager';
import { ENTITY_SPECIES } from '../engine/entities/EntitySpecies';
import { SpawnManager, type SerializedSpawnState } from '../engine/entities/SpawnManager';
import type { SpellSystem } from '../engine/magic/SpellSystem';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import { VoxelId } from '../types/voxel';
import type { WorldConfig } from '../types/world';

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

  initialize(ctx: EnginePluginContext): void {
    this.spawnManager = new SpawnManager(ctx.getConfig().seed);
    ctx.registerPluginService(this.id, this.spawnManager);

    for (const kind of WILDLIFE_KINDS) {
      const def = ENTITY_SPECIES[kind];
      ctx.registries.entities.register(`ecology:${kind}`, {
        name: def.name,
        category: def.diet,
      });
    }

    ctx.scheduler.register({
      id: 'ecology:wildlife-step',
      phase: 'movement',
      frequencyHz: 20,
      ownerId: this.id,
      update: ({ fixedDt }) => {
        const civ = ctx.getPluginService<CivilizationPluginService>('fantasy:civilization');
        const magic = ctx.getPluginService<SpellSystem>('fantasy:magic');

        this.spawnManager.step(fixedDt, {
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
          getTimeOfDay: () => 0.4,
          factionManager: civ?.factionManager,
          settlementManager: civ?.settlementManager,
          spellSystem: magic,
          onDamagePopup: (popup) => magic?.addDamagePopup(popup),
        });

        // Keep EntityWorld & SpatialIndex synchronized with active entities
        for (const ent of this.spawnManager.registry.getAll()) {
          if (ent.dead) {
            ctx.entities.removeEntity(ent.id);
          } else {
            ctx.entities.syncLegacyEntity(ent);
          }
        }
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
      16,
      (wx, wz) => ctx.worldData.getGenerator().sampleColumnInfo(wx, wz),
      worldConfig.seaLevel,
      ctx.worldData.getBounds(),
    );
    for (const ent of this.spawnManager.registry.getAll()) {
      ctx.entities.syncLegacyEntity(ent);
    }
  }

  onWorldLoaded(ctx: EnginePluginContext): void {
    for (const ent of this.spawnManager.registry.getAll()) {
      if (!ent.dead) ctx.entities.syncLegacyEntity(ent);
    }
  }

  serialize(): SerializedSpawnState {
    return this.spawnManager.serialize();
  }

  deserialize(state: SerializedSpawnState, ctx: EnginePluginContext): void {
    this.spawnManager.deserialize(state);
    ctx.entities.clear();
    for (const ent of this.spawnManager.registry.getAll()) {
      if (!ent.dead) ctx.entities.syncLegacyEntity(ent);
    }
  }

  dispose(ctx: EnginePluginContext): void {
    this.spawnManager.registry.clear();
    ctx.entities.clear();
  }
}
