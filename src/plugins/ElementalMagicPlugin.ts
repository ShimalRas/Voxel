import type { FactionManager } from '../engine/civilization/FactionManager';
import type { SpawnManager } from '../engine/entities/SpawnManager';
import { SPELL_DEFINITIONS } from '../engine/magic/SpellDefinitions';
import { SpellSystem, type SerializedSpellState } from '../engine/magic/SpellSystem';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import { VoxelId } from '../types/voxel';

/**
 * Provides elemental spellcasting, terrain-altering explosions/freezes,
 * lightning strikes, and floating damage popups.
 */
export class ElementalMagicPlugin implements EnginePlugin<Record<string, unknown>, SerializedSpellState> {
  readonly id = 'fantasy:magic';
  readonly version = '0.3.0';
  readonly dependencies = ['fantasy:species'];

  private readonly spellSystem = new SpellSystem();

  constructor(private readonly policy: { dependencies?: readonly string[] } = {}) {}

  initialize(ctx: EnginePluginContext): void {
    ctx.registerPluginService(this.id, this.spellSystem);
    for (const def of Object.values(SPELL_DEFINITIONS)) {
      ctx.registries.prefabs.register(`fantasy:spell_${def.id}`, def);
    }

    ctx.scheduler.register({
      id: 'fantasy:spell-system',
      phase: 'gameplay',
      dependencies: this.policy.dependencies,
      frequencyHz: 20,
      ownerId: this.id,
      update: ({ effectiveDt }) => {
        const spawner = ctx.getPluginService<SpawnManager>('ecology:wildlife');
        const civ = ctx.getPluginService<{ factionManager: FactionManager }>('fantasy:civilization');
        if (!spawner || !civ) return;

        this.spellSystem.step(
          effectiveDt,
          {
            getVoxel: (wx, wy, wz) => {
              const res = ctx.worldData.readVoxel(wx, wy, wz, { allowProceduralFallback: true });
              return res.voxelId ?? VoxelId.Air;
            },
            setVoxelFromSimulation: (wx, wy, wz, id) =>
              Boolean(ctx.worldData.writeVoxel(wx, wy, wz, id)),
            getBounds: () => ctx.worldData.getBounds(),
          },
          spawner.registry.getAll(),
          (kind, x, y, z, opts) => spawner.spawnEntity(kind, x, y, z, undefined, opts),
          civ.factionManager,
        );
      },
    });
  }

  onWorldCreated(): void {
    this.spellSystem.clear();
  }

  onWorldDisposed(): void {
    this.spellSystem.clear();
  }

  serialize(): SerializedSpellState {
    return this.spellSystem.serialize();
  }

  deserialize(state: SerializedSpellState): void {
    this.spellSystem.deserialize(state);
  }
}
