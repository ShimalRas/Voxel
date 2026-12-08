import type { BiomeId } from '../../../types/biome';
import { VoxelId } from '../../../types/voxel';
import type { WorldConfig } from '../../../types/world';

/**
 * Stage F: Hydrology generator.
 * Phase 1 fills open space below seaLevel with Water (or Ice in freezing temperatures).
 * Structured as an isolated subsystem for future Phase 2 drainage basins, rivers, and flow simulation.
 */
export class HydrologyGenerator {
  sampleWaterVoxel(
    wy: number,
    surfaceY: number,
    temperature: number,
    _biome: BiomeId,
    config: WorldConfig,
  ): number {
    if (wy <= surfaceY || wy > config.seaLevel) {
      return VoxelId.Air;
    }

    // Surface water freezes into ice in polar/freezing climates
    if (wy === config.seaLevel && temperature < 0.19) {
      return VoxelId.Ice;
    }

    return VoxelId.Water;
  }
}
