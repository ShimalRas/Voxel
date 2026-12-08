import { createDefaultWorldConfig } from '../../src/config/defaults';

export function compatibilityConfig() {
  return {
    ...createDefaultWorldConfig(), seed: 'phase2-fantasy-compatibility',
    generationType: 'flat' as const, worldWidth: 128, worldLength: 128, worldHeight: 64,
    baseElevation: 16, seaLevel: 8, vegetationDensity: 0, caveDensity: 0, workerCount: 0,
  };
}
