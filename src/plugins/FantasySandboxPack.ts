import type { EnginePlugin } from '../engine/plugins/PluginManager';
import { CivilizationPlugin } from './CivilizationPlugin';
import { ElementalMagicPlugin } from './ElementalMagicPlugin';
import { FantasySpeciesPlugin } from './FantasySpeciesPlugin';
import { FluidPhysicsPlugin } from './FluidPhysicsPlugin';
import { GodModePlugin } from './GodModePlugin';
import { RpgProgressionPlugin } from './RpgProgressionPlugin';
import { StandardMaterialsPlugin } from './StandardMaterialsPlugin';
import { WildlifeEcologyPlugin } from './WildlifeEcologyPlugin';

/**
 * Returns the complete default plugin bundle powering Reference App A (Fantasy World Studio).
 */
export function createFantasySandboxPlugins(): EnginePlugin<unknown, unknown>[] {
  return [
    new StandardMaterialsPlugin(),
    new FluidPhysicsPlugin(),
    new WildlifeEcologyPlugin(),
    new FantasySpeciesPlugin(),
    new RpgProgressionPlugin(),
    new ElementalMagicPlugin(),
    new CivilizationPlugin(),
    new GodModePlugin(),
  ];
}
