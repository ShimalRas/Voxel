import type { EnginePlugin, EnginePluginContext } from '../engine/plugins/PluginManager';

/**
 * Registers RPG progression components (Attributes, Mana, Skills, Traits, CombatStats)
 * onto EntityWorld for sentient races and mythic creatures.
 */
export class RpgProgressionPlugin implements EnginePlugin {
  readonly id = 'fantasy:rpg-progression';
  readonly version = '0.3.0';
  readonly dependencies = ['fantasy:species'];

  initialize(ctx: EnginePluginContext): void {
    ctx.entities.registerComponentType('Attributes');
    ctx.entities.registerComponentType('Mana');
    ctx.entities.registerComponentType('Skills');
    ctx.entities.registerComponentType('Spellbook');
    ctx.entities.registerComponentType('Faction');
  }
}
