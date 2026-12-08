import { FactionManager, type SerializedFactionState } from '../engine/civilization/FactionManager';
import { RACE_LIST } from '../engine/civilization/RaceDefinitions';
import { SettlementManager, type SerializedSettlementState } from '../engine/civilization/SettlementManager';
import type { SpawnManager } from '../engine/entities/SpawnManager';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import type { WorldConfig } from '../types/world';

export interface SerializedCivilizationPluginState {
  factions: SerializedFactionState;
  settlements: SerializedSettlementState;
}

/**
 * Manages sentient factions, diplomatic relations, stockpiles, settlement founding,
 * ConstructionSiteRegistry, autonomous building & Dragonoid-Dragon bonding.
 */
export class CivilizationPlugin
  implements EnginePlugin<Record<string, unknown>, SerializedCivilizationPluginState>
{
  readonly id = 'fantasy:civilization';
  readonly version = '0.3.0';
  readonly dependencies = ['fantasy:species', 'fantasy:rpg-progression', 'fantasy:magic'];

  readonly factionManager = new FactionManager();
  readonly settlementManager = new SettlementManager();

  constructor(private readonly policy: { frequencyHz?: number; starterSettlement?: boolean } = {}) {}

  initialize(ctx: EnginePluginContext): void {
    ctx.registerPluginService(this.id, {
      factionManager: this.factionManager,
      settlementManager: this.settlementManager,
    });

    for (const race of RACE_LIST) {
      ctx.registries.prefabs.register(`fantasy:race_${race.id}`, race);
    }

    ctx.scheduler.register({
      id: 'fantasy:settlements',
      phase: 'gameplay',
      frequencyHz: this.policy.frequencyHz ?? 5,
      ownerId: this.id,
      update: ({ effectiveDt }) => {
        const spawner = ctx.getPluginService<SpawnManager>('ecology:wildlife');
        if (!spawner) return;

        this.settlementManager.step(
          effectiveDt,
          {
            getVoxel: (wx, wy, wz) => {
              const res = ctx.worldData.readVoxel(wx, wy, wz, { allowProceduralFallback: true });
              return res.voxelId ?? undefined;
            },
            setVoxelFromSimulation: (wx, wy, wz, id) =>
              Boolean(ctx.worldData.writeVoxel(wx, wy, wz, id)),
            sampleSurfaceY: (wx, wz) =>
              ctx.worldQuery.getSurfaceHeight(wx, wz).surfaceY ?? ctx.getConfig().seaLevel,
            getSeaLevel: () => ctx.getConfig().seaLevel,
            getBounds: () => ctx.worldData.getBounds(),
          },
          this.factionManager,
          spawner,
        );
      },
    });
  }

  onWorldCreated(ctx: EnginePluginContext, worldConfig: WorldConfig): void {
    this.factionManager.clear();
    this.settlementManager.clear();

    if (this.policy.starterSettlement === false) return;

    const spawner = ctx.getPluginService<SpawnManager>('ecology:wildlife');
    if (!spawner) return;

    // Seed starter Human outpost on dry land near origin (matching Reference App A behavior)
    for (let radius = 0; radius <= 40; radius += 8) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        const wx = Math.round(Math.cos(angle) * radius);
        const wz = Math.round(Math.sin(angle) * radius);
        const col = ctx.worldData.sampleColumn(wx, wz);
        if (
          col &&
          col.surfaceY > worldConfig.seaLevel + 1 &&
          col.surfaceY < worldConfig.worldHeight - 16
        ) {
          const faction = this.factionManager.getOrCreateRaceFaction('human');
          this.settlementManager.foundSettlement(
            faction.id,
            'human',
            wx,
            col.surfaceY + 1,
            wz,
            {
              getVoxel: (x, y, z) => ctx.worldData.readVoxel(x, y, z).voxelId ?? undefined,
              setVoxelFromSimulation: (x, y, z, id) => Boolean(ctx.worldData.writeVoxel(x, y, z, id)),
              sampleSurfaceY: (x, z) =>
                ctx.worldQuery.getSurfaceHeight(x, z).surfaceY ?? worldConfig.seaLevel,
              getSeaLevel: () => worldConfig.seaLevel,
              getBounds: () => ctx.worldData.getBounds(),
            },
            spawner,
          );
          return;
        }
      }
    }
  }

  onWorldDisposed(): void {
    this.factionManager.clear();
    this.settlementManager.clear();
  }

  serialize(): SerializedCivilizationPluginState {
    return {
      factions: this.factionManager.serialize(),
      settlements: this.settlementManager.serialize(),
    };
  }

  deserialize(state: SerializedCivilizationPluginState): void {
    if (state.factions) this.factionManager.deserialize(state.factions);
    if (state.settlements) this.settlementManager.deserialize(state.settlements);
  }
}
