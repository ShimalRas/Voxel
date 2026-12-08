import type { FactionManager } from '../engine/civilization/FactionManager';
import type { SettlementManager } from '../engine/civilization/SettlementManager';
import type { SpawnManager } from '../engine/entities/SpawnManager';
import { applyGodPower } from '../engine/godmode/GodPowers';
import type { SpellSystem } from '../engine/magic/SpellSystem';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import type { GodPowerId } from '../types/magic';

export interface GodModeService {
  invokePower(powerId: GodPowerId, wx: number, wy: number, wz: number): string;
}

/**
 * Exposes all 17 divine powers (terrain shaping, miracles, founding all 5 races
 * including Dragonoids, and summoning Fire/Frost/Crystal Dragons) as an optional plugin.
 */
export class GodModePlugin implements EnginePlugin {
  readonly id = 'fantasy:god-mode';
  readonly version = '0.3.0';
  readonly dependencies = ['fantasy:civilization', 'fantasy:magic'];

  initialize(ctx: EnginePluginContext): void {
    const service: GodModeService = {
      invokePower: (powerId, wx, wy, wz) => {
        const civ = ctx.getPluginService<{
          factionManager: FactionManager;
          settlementManager: SettlementManager;
        }>('fantasy:civilization');
        const spawner = ctx.getPluginService<SpawnManager>('ecology:wildlife');
        const spellSystem = ctx.getPluginService<SpellSystem>('fantasy:magic');

        if (!civ || !spawner || !spellSystem) {
          throw new Error('Required fantasy services are not active.');
        }

        return applyGodPower(powerId, wx, wy, wz, {
          getVoxel: (x, y, z) => ctx.worldData.readVoxel(x, y, z).voxelId ?? undefined,
          setVoxelFromSimulation: (x, y, z, id) => Boolean(ctx.worldData.writeVoxel(x, y, z, id)),
          sampleSurfaceY: (x, z) => ctx.worldQuery.getSurfaceHeight(x, z).surfaceY ?? ctx.getConfig().seaLevel,
          getSeaLevel: () => ctx.getConfig().seaLevel,
          getBounds: () => ctx.worldData.getBounds(),
          factionManager: civ.factionManager,
          settlementManager: civ.settlementManager,
          spawnManager: spawner,
          spellSystem,
        });
      },
    };

    ctx.registerPluginService(this.id, service);
  }
}
