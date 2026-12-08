export type BiomeId =
  | 'ocean'
  | 'beach'
  | 'plains'
  | 'grassland'
  | 'temperate_forest'
  | 'dense_forest'
  | 'tropical_rainforest'
  | 'desert'
  | 'savanna'
  | 'taiga'
  | 'tundra'
  | 'mountain'
  | 'snowy_mountain'
  | 'swamp';

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  mapColor: string;
  surfaceVoxel: number;
  subsurfaceVoxel: number;
  grassTint: string;
  foliageTint: string;
  treeDensityMultiplier: number;
  bushDensityMultiplier: number;
}
