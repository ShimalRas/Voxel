import type { WorldConfig } from '../../../types/world';
import { clamp01 } from '../../utilities/ColorUtils';
import { SeededNoise } from '../noise/Noise';

/**
 * Stage A: Large-scale continental landmass pattern generator.
 * Returns normalized continentalness in [-1, 1] where > 0 favors land and < 0 favors ocean.
 */
export class ContinentalGenerator {
  private readonly noise: SeededNoise;
  private readonly warpNoise: SeededNoise;

  constructor(seed: string) {
    this.noise = new SeededNoise(`${seed}:continental`);
    this.warpNoise = new SeededNoise(`${seed}:continental_warp`);
  }

  sample(wx: number, wz: number, config: WorldConfig): number {
    if (config.generationType === 'flat') {
      return 0.45;
    }

    // Domain warp for organic coastlines
    const warpScale = 1 / Math.max(64, config.continentalScale * 0.6);
    const wxWarped = wx + this.warpNoise.noise2D(wx * warpScale, wz * warpScale) * config.continentalScale * 0.18;
    const wzWarped = wz + this.warpNoise.noise2D(wx * warpScale + 91.3, wz * warpScale - 47.2) * config.continentalScale * 0.18;

    const scale = 1 / Math.max(32, config.continentalScale);
    let base = this.noise.fbm2D(wxWarped, wzWarped, 4, 0.55, 2.05, scale);

    // Ocean coverage shift: 0.42 oceanCoverage -> ~0.16 bias toward land; 0.85 -> strong ocean
    const oceanBias = (0.45 - config.oceanCoverage) * 1.15;

    // Normalized radial distance from world center [0..1.414]
    const halfW = Math.max(1, config.worldWidth * 0.5);
    const halfL = Math.max(1, config.worldLength * 0.5);
    const nx = wx / halfW;
    const nz = wz / halfL;
    const radialDist = Math.sqrt(nx * nx + nz * nz);

    switch (config.generationType) {
      case 'single-island': {
        const shape = 1.0 - Math.pow(clamp01(radialDist * 0.92), 1.65);
        const falloff = config.islandFalloff * Math.pow(clamp01((radialDist - 0.52) / 0.48), 1.4);
        return clampRange(shape * 0.9 + base * 0.48 - falloff * 1.25 - 0.15 + oceanBias * 0.5, -1, 1);
      }
      case 'archipelago': {
        const islandNoise = this.noise.fbm2D(wxWarped * 2.3 + 400, wzWarped * 2.3 - 200, 4, 0.52, 2.1, scale);
        const edgeFade = config.islandFalloff * Math.pow(clamp01((radialDist - 0.65) / 0.35), 1.6);
        return clampRange(islandNoise * 0.85 + base * 0.25 + oceanBias * 0.8 - 0.12 - edgeFade, -1, 1);
      }
      case 'supercontinent': {
        const centerMass = 1.0 - Math.pow(clamp01(radialDist * 0.72), 1.9);
        const edgeFade = config.islandFalloff * Math.pow(clamp01((radialDist - 0.7) / 0.32), 1.7);
        return clampRange(centerMass * 0.72 + base * 0.55 + oceanBias * 0.55 - edgeFade, -1, 1);
      }
      case 'inland': {
        return clampRange(Math.max(0.08, base * 0.6 + 0.42), -1, 1);
      }
      case 'continents':
      default: {
        // Optional subtle ocean border if boundaryType === 'ocean'
        const borderFade =
          config.boundaryType === 'ocean'
            ? config.islandFalloff * 0.85 * Math.pow(clamp01((radialDist - 0.76) / 0.24), 1.8)
            : 0;
        return clampRange(base + oceanBias - borderFade, -1, 1);
      }
    }
  }
}

function clampRange(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
