import type { BiomeId } from '../../../types/biome';
import { VoxelId } from '../../../types/voxel';
import type { WorldConfig } from '../../../types/world';
import { getBiomeDefinition } from '../biomes/BiomeClassifier';
import { SeededNoise } from '../noise/Noise';

/**
 * Stage E: Geological stratification & mineral resource generator.
 * Produces bedrock, deep basalt/granite/limestone strata, desert sandstone/terracotta,
 * coastal sediments, and deterministic coal/iron/glow-crystal ore veins.
 */
export class GeologyGenerator {
  private readonly strataNoise: SeededNoise;
  private readonly oreNoise: SeededNoise;

  constructor(seed: string) {
    this.strataNoise = new SeededNoise(`${seed}:geology`);
    this.oreNoise = new SeededNoise(`${seed}:ores`);
  }

  sampleVoxel(
    wx: number,
    wy: number,
    wz: number,
    surfaceY: number,
    biome: BiomeId,
    config: WorldConfig,
  ): number {
    if (wy <= 0) {
      return VoxelId.Bedrock;
    }
    if (wy > surfaceY) {
      return VoxelId.Air;
    }

    const depth = surfaceY - wy;
    const def = getBiomeDefinition(biome);

    // Deep bedrock irregularity at y = 1
    if (wy === 1) {
      const n = this.strataNoise.noise2D(wx * 0.35, wz * 0.35);
      if (n > 0.25) return VoxelId.Bedrock;
    }

    // Surface voxel
    if (depth === 0) {
      if (biome === 'ocean') {
        const patch = this.strataNoise.noise2D(wx * 0.08, wz * 0.08);
        if (patch > 0.38) return VoxelId.Gravel;
        if (patch < -0.42) return VoxelId.Clay;
      }
      if (biome === 'mountain' && surfaceY > config.seaLevel + 18) {
        const scree = this.strataNoise.noise2D(wx * 0.12, wz * 0.12);
        if (scree > 0.48) return VoxelId.Gravel;
        if (scree < -0.42) return VoxelId.Granite;
      }
      if (biome === 'desert') {
        const mesa = this.strataNoise.noise2D(wx * 0.055, wz * 0.055);
        if (mesa > 0.56 && surfaceY > config.seaLevel + 8) return VoxelId.Terracotta;
      }
      return def.surfaceVoxel;
    }

    // Subsurface soil/sediment depth (2 to 4 blocks)
    const soilDepth =
      biome === 'mountain' || biome === 'snowy_mountain'
        ? 1
        : 3 + (this.strataNoise.noise2D(wx * 0.09, wz * 0.09) > 0.1 ? 1 : 0);

    if (depth <= soilDepth) {
      if (biome === 'desert' && depth >= 2) {
        return VoxelId.Sandstone;
      }
      return def.subsurfaceVoxel;
    }

    // Desert upper rock strata -> Sandstone & Terracotta
    if (biome === 'desert' && depth <= 11) {
      const band = this.strataNoise.noise2D(wx * 0.04, wz * 0.04) + wy * 0.08;
      return Math.sin(band * 1.4) > 0.35 ? VoxelId.Terracotta : VoxelId.Sandstone;
    }

    // Mineral veins driven by geologicalResourceDensity (single 3D noise evaluation)
    const resDensity = config.geologicalResourceDensity;
    if (resDensity > 0.02 && depth >= 2) {
      const oreThresholdShift = (1 - resDensity) * 0.14;
      const oreVal = this.oreNoise.noise3D(wx * 0.14 + 17, wy * 0.14 - 11, wz * 0.14 + 29);
      if (wy < config.seaLevel + 4 && oreVal > 0.72 + oreThresholdShift * 0.75) {
        return VoxelId.GlowCrystal;
      }
      if (oreVal > 0.61 + oreThresholdShift) {
        return VoxelId.CoalOre;
      }
      if (oreVal < -(0.65 + oreThresholdShift)) {
        return VoxelId.IronOre;
      }
    }

    // Damp forest / cave-near mossy stone
    if (
      depth <= 6 &&
      (biome === 'temperate_forest' ||
        biome === 'dense_forest' ||
        biome === 'tropical_rainforest' ||
        biome === 'swamp')
    ) {
      const moss = this.strataNoise.noise3D(wx * 0.12, wy * 0.12, wz * 0.12);
      if (moss > 0.35) return VoxelId.MossyStone;
    }

    // Geological rock strata
    const band = this.strataNoise.noise3D(wx * 0.04, wy * 0.09, wz * 0.04);
    const deepRatio = wy < Math.max(10, config.seaLevel * 0.42);
    if (deepRatio || band > 0.36) {
      return VoxelId.DarkStone;
    }
    if (band < -0.34) {
      return VoxelId.Limestone;
    }
    if (wy > config.seaLevel + 10 && band > 0.16 && band <= 0.36) {
      return VoxelId.Granite;
    }

    return VoxelId.Stone;
  }
}
