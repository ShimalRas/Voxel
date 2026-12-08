import type { BiomeDefinition, BiomeId } from '../../../types/biome';
import { VoxelId } from '../../../types/voxel';
import type { WorldConfig } from '../../../types/world';

export const BIOME_DEFINITIONS: Record<BiomeId, BiomeDefinition> = {
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    mapColor: '#1e5f8a',
    surfaceVoxel: VoxelId.Sand,
    subsurfaceVoxel: VoxelId.Clay,
    grassTint: '#5d9e44',
    foliageTint: '#3e8037',
    treeDensityMultiplier: 0,
    bushDensityMultiplier: 0,
  },
  beach: {
    id: 'beach',
    name: 'Beach',
    mapColor: '#e0cc89',
    surfaceVoxel: VoxelId.Sand,
    subsurfaceVoxel: VoxelId.Sand,
    grassTint: '#8ab052',
    foliageTint: '#599441',
    treeDensityMultiplier: 0.12,
    bushDensityMultiplier: 0.2,
  },
  plains: {
    id: 'plains',
    name: 'Plains',
    mapColor: '#7eb856',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#72b04b',
    foliageTint: '#4f913d',
    treeDensityMultiplier: 0.25,
    bushDensityMultiplier: 0.55,
  },
  grassland: {
    id: 'grassland',
    name: 'Grassland',
    mapColor: '#6aa646',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#65a844',
    foliageTint: '#488838',
    treeDensityMultiplier: 0.4,
    bushDensityMultiplier: 0.7,
  },
  temperate_forest: {
    id: 'temperate_forest',
    name: 'Temperate Forest',
    mapColor: '#488a3e',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#569943',
    foliageTint: '#3b7b35',
    treeDensityMultiplier: 1.0,
    bushDensityMultiplier: 0.9,
  },
  dense_forest: {
    id: 'dense_forest',
    name: 'Dense Forest',
    mapColor: '#2f6c31',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#47843a',
    foliageTint: '#2c682b',
    treeDensityMultiplier: 1.55,
    bushDensityMultiplier: 1.15,
  },
  tropical_rainforest: {
    id: 'tropical_rainforest',
    name: 'Tropical Rainforest',
    mapColor: '#227c3d',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Mud,
    grassTint: '#389e48',
    foliageTint: '#258739',
    treeDensityMultiplier: 1.75,
    bushDensityMultiplier: 1.35,
  },
  desert: {
    id: 'desert',
    name: 'Desert',
    mapColor: '#dfb86c',
    surfaceVoxel: VoxelId.Sand,
    subsurfaceVoxel: VoxelId.Sand,
    grassTint: '#b8a24b',
    foliageTint: '#6a8f3d',
    treeDensityMultiplier: 0.18,
    bushDensityMultiplier: 0.25,
  },
  savanna: {
    id: 'savanna',
    name: 'Savanna',
    mapColor: '#b7a44b',
    surfaceVoxel: VoxelId.DryGrass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#b5a24a',
    foliageTint: '#6f873a',
    treeDensityMultiplier: 0.38,
    bushDensityMultiplier: 0.6,
  },
  taiga: {
    id: 'taiga',
    name: 'Taiga',
    mapColor: '#3f6951',
    surfaceVoxel: VoxelId.Grass,
    subsurfaceVoxel: VoxelId.Dirt,
    grassTint: '#4b7857',
    foliageTint: '#2f5c43',
    treeDensityMultiplier: 1.15,
    bushDensityMultiplier: 0.65,
  },
  tundra: {
    id: 'tundra',
    name: 'Tundra',
    mapColor: '#c9d7dc',
    surfaceVoxel: VoxelId.Snow,
    subsurfaceVoxel: VoxelId.Gravel,
    grassTint: '#8da397',
    foliageTint: '#566f62',
    treeDensityMultiplier: 0.08,
    bushDensityMultiplier: 0.2,
  },
  mountain: {
    id: 'mountain',
    name: 'Mountain',
    mapColor: '#7c828c',
    surfaceVoxel: VoxelId.Stone,
    subsurfaceVoxel: VoxelId.Stone,
    grassTint: '#658057',
    foliageTint: '#446340',
    treeDensityMultiplier: 0.14,
    bushDensityMultiplier: 0.2,
  },
  snowy_mountain: {
    id: 'snowy_mountain',
    name: 'Snowy Mountain',
    mapColor: '#edf3f7',
    surfaceVoxel: VoxelId.Snow,
    subsurfaceVoxel: VoxelId.Stone,
    grassTint: '#8ca19b',
    foliageTint: '#4d675b',
    treeDensityMultiplier: 0.03,
    bushDensityMultiplier: 0.05,
  },
  swamp: {
    id: 'swamp',
    name: 'Swamp',
    mapColor: '#4e633c',
    surfaceVoxel: VoxelId.Mud,
    subsurfaceVoxel: VoxelId.Clay,
    grassTint: '#55733b',
    foliageTint: '#3f5f2e',
    treeDensityMultiplier: 0.75,
    bushDensityMultiplier: 1.1,
  },
};

/**
 * Stage D: Classify biome from elevation, temperature, and humidity.
 */
export function classifyBiome(
  surfaceY: number,
  temperature: number,
  humidity: number,
  config: WorldConfig,
): BiomeId {
  const sea = config.seaLevel;
  const headroom = Math.max(12, config.worldHeight - sea);
  const relHeight = (surfaceY - sea) / headroom;

  if (surfaceY < sea - 1) {
    return 'ocean';
  }

  // High altitude alpine peaks
  if (relHeight > 0.56 || surfaceY > sea + Math.max(24, headroom * 0.52)) {
    return temperature < 0.42 || relHeight > 0.72 ? 'snowy_mountain' : 'mountain';
  }

  // Coastal beach strip (unless frigid)
  if (surfaceY <= sea + 2) {
    if (temperature < 0.22) {
      return 'tundra';
    }
    if (humidity > 0.72 && temperature > 0.45) {
      return 'swamp';
    }
    return 'beach';
  }

  // Mid-altitude rocky foothills
  if (relHeight > 0.44 && humidity < 0.55) {
    return 'mountain';
  }

  // Lowland humid basins -> swamp
  if (surfaceY <= sea + 6 && humidity > 0.76 && temperature > 0.38 && temperature < 0.78) {
    return 'swamp';
  }

  // Cold climates
  if (temperature < 0.24) {
    return 'tundra';
  }
  if (temperature < 0.39) {
    return humidity >= 0.42 ? 'taiga' : 'tundra';
  }

  // Temperate climates
  if (temperature < 0.67) {
    if (humidity < 0.27) return 'desert';
    if (humidity < 0.43) return 'plains';
    if (humidity < 0.57) return 'grassland';
    if (humidity < 0.74) return 'temperate_forest';
    return 'dense_forest';
  }

  // Warm / tropical climates
  if (humidity < 0.32) return 'desert';
  if (humidity < 0.55) return 'savanna';
  if (humidity < 0.72) return 'grassland';
  return 'tropical_rainforest';
}

export function getBiomeDefinition(id: BiomeId): BiomeDefinition {
  return BIOME_DEFINITIONS[id];
}
