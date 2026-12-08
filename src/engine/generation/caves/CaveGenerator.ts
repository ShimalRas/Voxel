import type { WorldConfig } from '../../../types/world';
import { SeededNoise } from '../noise/Noise';

/**
 * Stage G: Deterministic 3D cave cavity generator.
 * Carves real underground air voids while preserving bedrock and preventing flooded ocean-floor voids.
 */
export class CaveGenerator {
  private readonly caveNoiseA: SeededNoise;
  private readonly caveNoiseB: SeededNoise;

  constructor(seed: string) {
    this.caveNoiseA = new SeededNoise(`${seed}:caves_a`);
    this.caveNoiseB = new SeededNoise(`${seed}:caves_b`);
  }

  isCaveAir(
    wx: number,
    wy: number,
    wz: number,
    surfaceY: number,
    config: WorldConfig,
  ): boolean {
    if (config.caveDensity <= 0.01) return false;
    // Protect bedrock floor and near-sea-level submerged ocean floor
    if (wy <= 2) return false;
    if (surfaceY <= config.seaLevel + 1 && wy <= config.seaLevel) return false;

    const freq = config.caveFrequency;
    // Spaghetti-style dual-ridge intersection + chamber noise
    const a = Math.abs(this.caveNoiseA.noise3D(wx * freq, wy * freq * 1.2, wz * freq));
    const b = Math.abs(this.caveNoiseB.noise3D(wx * freq + 123.4, wy * freq * 1.2 - 77.1, wz * freq + 45.2));
    const tunnelMetric = a * a + b * b;

    // Higher caveDensity widens tunnel threshold
    const threshold = 0.018 + config.caveDensity * 0.095;

    // Taper caves slightly right at surface unless density is high so terrain doesn't disintegrate
    const depthBelowSurface = surfaceY - wy;
    if (depthBelowSurface < 2 && config.caveDensity < 0.6) {
      return tunnelMetric < threshold * 0.55;
    }

    return tunnelMetric < threshold;
  }
}
