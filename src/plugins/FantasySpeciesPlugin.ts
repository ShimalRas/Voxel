import { ENTITY_SPECIES } from '../engine/entities/EntitySpecies';
import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';

const FANTASY_SPECIES = [
  'human',
  'elf',
  'orc',
  'dwarf',
  'dragonoid',
  'golem',
  'fire_dragon',
  'frost_dragon',
  'crystal_dragon',
] as const;

/**
 * Registers fantasy sentient races (Human, Elf, Orc, Dwarf, Dragonoid, Rune Golem)
 * and apex Dragon species into ContentRegistries.
 */
export class FantasySpeciesPlugin implements EnginePlugin {
  readonly id = 'fantasy:species';
  readonly version = '0.3.0';
  readonly dependencies = ['ecology:wildlife'];

  initialize(ctx: EnginePluginContext): void {
    for (const kind of FANTASY_SPECIES) {
      const def = ENTITY_SPECIES[kind];
      ctx.registries.entities.register(`fantasy:${kind}`, {
        name: def.name,
        category: def.diet,
      });
    }
    ctx.registries.navigation.register('fantasy:voxel-astar', {
      description: '2.5D terrain/hazard-aware A* pathfinder for sentient squads and builders.',
    });
  }
}
