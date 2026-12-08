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
 * Fantasy's compatibility policy preserves the graphical application's original tick order.
 */
export interface FantasySimulationPolicy {
  initialWildlife: number;
  settlementFrequencyHz: number;
  starterSettlement: boolean;
}

export const DEFAULT_FANTASY_POLICY: Readonly<FantasySimulationPolicy> = Object.freeze({
  initialWildlife: 20, settlementFrequencyHz: 20, starterSettlement: true,
});

export function createFantasySandboxPlugins(options: Partial<FantasySimulationPolicy> = {}): EnginePlugin<unknown, unknown>[] {
  const policy = { ...DEFAULT_FANTASY_POLICY, ...options };
  if (!Number.isInteger(policy.initialWildlife) || policy.initialWildlife < 0 || policy.initialWildlife > 120 ||
    !Number.isFinite(policy.settlementFrequencyHz) || policy.settlementFrequencyHz <= 0) {
    throw new Error('Invalid Fantasy simulation policy.');
  }
  return [
    new StandardMaterialsPlugin(),
    new FluidPhysicsPlugin(),
    new WildlifeEcologyPlugin({ initialPopulation: policy.initialWildlife,
      phase: 'gameplay', dependencies: ['fantasy:settlements'] }),
    new FantasySpeciesPlugin(),
    new RpgProgressionPlugin(),
    new ElementalMagicPlugin({ dependencies: ['ecology:wildlife-step'] }),
    new CivilizationPlugin({ frequencyHz: policy.settlementFrequencyHz, starterSettlement: policy.starterSettlement }),
    new GodModePlugin(),
  ];
}
