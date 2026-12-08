import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';
import type { SerializedFluidState } from '../engine/simulation/FluidSimulator';

/**
 * Enables cellular fluid dynamics (Water, Lava, Mineral Reactions, Sand/Gravel gravity).
 */
export class FluidPhysicsPlugin implements EnginePlugin<Record<string, unknown>, SerializedFluidState> {
  readonly id = 'core:fluid-physics';
  readonly version = '0.3.0';
  readonly dependencies = ['core:standard-materials'];

  private ctx: EnginePluginContext | null = null;

  initialize(ctx: EnginePluginContext): void {
    this.ctx = ctx;
    ctx.registries.physics.register('core:cellular-fluids', {
      description: 'Bounded Water/Lava flow, draining, obsidian reactions, and granular block gravity.',
    });

    ctx.scheduler.register({
      id: 'physics:fluid-simulator',
      phase: 'physics',
      frequencyHz: 20,
      ownerId: this.id,
      update: ({ tick }) => {
        ctx.chunkManager.stepPhysics(tick);
      },
    });
  }

  serialize(): SerializedFluidState {
    return this.ctx?.chunkManager.fluidSimulator.serialize() ?? {
      fluidMeta: [],
      waterQueue: [],
      lavaQueue: [],
      fallingQueue: [],
    };
  }

  deserialize(state: SerializedFluidState, ctx: EnginePluginContext): void {
    ctx.chunkManager.fluidSimulator.deserialize(state);
  }
}
