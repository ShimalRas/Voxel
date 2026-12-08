import type { WorldConfig } from '../../../types/world';
import { clamp01 } from '../../utilities/ColorUtils';
import { SeededNoise } from '../noise/Noise';
import { ContinentalGenerator } from './ContinentalGenerator';

export interface ElevationSample {
  surfaceY: number;
  continentalness: number;
  mountainFactor: number;
  valleyFactor: number;
}

/**
 * Stage B: Multi-layer terrain elevation combining continental shelf,
 * rolling FBM hills, plateau shaping, river-like valleys, and ridged mountains.
 */
export class ElevationGenerator {
  private readonly continental: ContinentalGenerator;
  private readonly hillNoise: SeededNoise;
  private readonly mountainNoise: SeededNoise;
  private readonly valleyNoise: SeededNoise;
  private readonly detailNoise: SeededNoise;

  constructor(seed: string) {
    this.continental = new ContinentalGenerator(seed);
    this.hillNoise = new SeededNoise(`${seed}:hills`);
    this.mountainNoise = new SeededNoise(`${seed}:mountains`);
    this.valleyNoise = new SeededNoise(`${seed}:valleys`);
    this.detailNoise = new SeededNoise(`${seed}:detail`);
  }

  sample(wx: number, wz: number, config: WorldConfig): ElevationSample {
    const maxTerrainY = Math.max(2, config.worldHeight - 2);

    if (config.generationType === 'flat') {
      const flatY = Math.min(maxTerrainY, Math.max(2, Math.round(config.baseElevation)));
      return {
        surfaceY: flatY,
        continentalness: 0.45,
        mountainFactor: 0,
        valleyFactor: 0,
      };
    }

    const cont = this.continental.sample(wx, wz, config);

    // Coastal & ocean floor shaping
    const sea = config.seaLevel;
    const headroom = Math.max(12, config.worldHeight - sea - 6);

    if (cont < 0) {
      // Ocean floor depth proportional to negative continentalness
      const oceanFloorNoise = this.detailNoise.fbm2D(wx, wz, 3, 0.5, 2.0, config.terrainFrequency * 1.4);
      const depthNorm = clamp01(-cont);
      const maxOceanDepth = Math.max(6, Math.min(sea - 4, 24));
      const floorY = sea - 2 - depthNorm * maxOceanDepth + oceanFloorNoise * 3.5;
      const surfaceY = Math.max(2, Math.min(maxTerrainY, Math.round(floorY)));
      return {
        surfaceY,
        continentalness: cont,
        mountainFactor: 0,
        valleyFactor: 0,
      };
    }

    // Smooth coastal ramp near cont = 0..0.18 so beaches & coastal plains form naturally
    const inlandFactor = smoothstep(0, 0.24, cont);
    const broadLandRise = Math.pow(clamp01(cont), 0.85) * headroom * 0.22;

    // Rolling hills (FBM)
    const hillVal = this.hillNoise.fbm2D(
      wx,
      wz,
      config.noiseOctaves,
      config.noisePersistence,
      config.noiseLacunarity,
      config.terrainFrequency,
    );
    const hillAmp = headroom * (0.1 + config.hillDensity * 0.24) * (0.65 + config.terrainRoughness * 0.65);
    const hillContrib = (hillVal * 0.5 + 0.5) * hillAmp * inlandFactor;

    // Plateau / terrace modulation for natural varied topography
    const rawDetail = this.detailNoise.noise2D(wx * config.terrainFrequency * 2.2, wz * config.terrainFrequency * 2.2);
    const detailContrib = rawDetail * (1.2 + config.terrainRoughness * 2.8) * inlandFactor;

    // Ridged mountains concentrated in inland regions
    const mtnMaskRaw = this.mountainNoise.fbm2D(
      wx + 317,
      wz - 511,
      3,
      0.5,
      2.0,
      config.mountainFrequency * 0.65,
    );
    const mtnMask = smoothstep(0.05, 0.55, mtnMaskRaw * 0.5 + 0.5) * smoothstep(0.14, 0.45, cont);
    const ridged = this.mountainNoise.ridged2D(
      wx,
      wz,
      Math.max(3, config.noiseOctaves),
      config.noisePersistence,
      config.noiseLacunarity,
      config.mountainFrequency,
    );
    const mountainFactor = clamp01(ridged * mtnMask);
    const mountainContrib = Math.pow(mountainFactor, 1.35) * headroom * 0.68 * config.mountainIntensity;

    // Valleys (carved smoothly along zero-crossings of low-freq noise)
    const vRaw = Math.abs(this.valleyNoise.fbm2D(wx - 210, wz + 140, 3, 0.5, 2.0, config.mountainFrequency * 1.15));
    const valleyFactor = (1.0 - smoothstep(0.0, 0.22, vRaw)) * inlandFactor;
    const valleyCarve = valleyFactor * config.valleyIntensity * Math.min(16, headroom * 0.28);

    // Base elevation starts just above sea level on land
    const landBase = Math.max(sea, config.baseElevation);
    const rawY = landBase + broadLandRise + hillContrib + mountainContrib + detailContrib - valleyCarve;
    const surfaceY = Math.max(2, Math.min(maxTerrainY, Math.round(rawY)));

    return {
      surfaceY,
      continentalness: cont,
      mountainFactor,
      valleyFactor,
    };
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}
