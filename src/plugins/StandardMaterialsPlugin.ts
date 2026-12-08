import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';

/**
 * Registers the standard 36 voxel materials with namespaced IDs ("core:air", "standard:grass", etc.)
 * into EngineRegistries while preserving numeric VoxelId 0..35.
 */
export class StandardMaterialsPlugin implements EnginePlugin {
  readonly id = 'core:standard-materials';
  readonly version = '0.3.0';

  initialize(ctx: EnginePluginContext): void {
    for (const def of ctx.voxelRegistry.getAll()) {
      const ns = ctx.voxelRegistry.getNamespacedId(def.id) ?? `standard:block_${def.id}`;
      ctx.registries.materials.register(
        ns,
        {
          name: def.name,
          color: def.displayColor,
          category: def.category,
        },
        def.id,
      );
    }

    ctx.registries.generators.register('voxel:procedural-terrain', {
      version: String(ctx.getConfig().generatorVersion ?? '1.0.0'),
      description: 'Deterministic 8-stage continent, elevation, climate, biome, geology, and flora generator.',
    });
  }
}
