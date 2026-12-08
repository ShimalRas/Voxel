export type WorldPresetId =
  | 'micro'
  | 'small'
  | 'medium'
  | 'large'
  | 'massive'
  | 'continental'
  | 'custom';

export type WorldBoundaryType = 'finite' | 'ocean' | 'void';

export type WorldGenerationType =
  | 'continents'
  | 'single-island'
  | 'archipelago'
  | 'supercontinent'
  | 'inland'
  | 'flat';

export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type AOQuality = 'off' | 'low' | 'high';

export interface WorldConfig {
  // General settings
  worldName: string;
  seed: string;
  preset: WorldPresetId;
  worldWidth: number;
  worldLength: number;
  worldHeight: number;
  voxelSize: number;
  chunkSize: number;
  boundaryType: WorldBoundaryType;
  generationType: WorldGenerationType;
  generatorVersion: string;

  // Terrain settings
  baseElevation: number;
  seaLevel: number;
  continentalScale: number;
  terrainFrequency: number;
  terrainRoughness: number;
  mountainIntensity: number;
  mountainFrequency: number;
  hillDensity: number;
  valleyIntensity: number;
  oceanCoverage: number;
  islandFalloff: number;
  noiseOctaves: number;
  noisePersistence: number;
  noiseLacunarity: number;

  // Environmental settings
  globalTemperature: number;
  globalHumidity: number;
  biomeDiversity: number;
  vegetationDensity: number;
  treeDensity: number;
  caveFrequency: number;
  caveDensity: number;
  /** Reserved for Phase 2 geological resource distribution. */
  geologicalResourceDensity: number;

  // Performance settings
  renderDistance: number;
  chunkGenerationBudget: number;
  maxLoadedChunks: number;
  workerCount: number;
  shadowQuality: ShadowQuality;
  aoQuality: AOQuality;
  maxPixelRatio: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  minChunkX: number;
  maxChunkX: number;
  minChunkY: number;
  maxChunkY: number;
  minChunkZ: number;
  maxChunkZ: number;
}

export interface WorldValidationResult {
  valid: boolean;
  errors: string[];
}
