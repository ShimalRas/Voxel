import type { WorldConfig, WorldValidationResult } from '../../types/world';

const VALID_BOUNDARIES = new Set(['finite', 'ocean', 'void']);
const VALID_GEN_TYPES = new Set([
  'continents',
  'single-island',
  'archipelago',
  'supercontinent',
  'inland',
  'flat',
]);
const VALID_SHADOWS = new Set(['off', 'low', 'medium', 'high']);
const VALID_AO = new Set(['off', 'low', 'high']);

function checkRange(
  errors: string[],
  value: number,
  name: string,
  min: number,
  max: number,
  integer = false,
): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push(`${name} must be a finite number.`);
    return;
  }
  if (integer && !Number.isInteger(value)) {
    errors.push(`${name} must be an integer.`);
  }
  if (value < min || value > max) {
    errors.push(`${name} (${value}) must be between ${min} and ${max}.`);
  }
}

export function validateWorldConfig(config: WorldConfig): WorldValidationResult {
  const errors: string[] = [];

  if (!config.worldName || config.worldName.trim().length === 0) {
    errors.push('World name cannot be empty.');
  }
  if (!config.seed || config.seed.trim().length === 0) {
    errors.push('World seed cannot be empty.');
  }
  if (!VALID_BOUNDARIES.has(config.boundaryType)) {
    errors.push(`Unsupported boundaryType: ${config.boundaryType}.`);
  }
  if (!VALID_GEN_TYPES.has(config.generationType)) {
    errors.push(`Unsupported generationType: ${config.generationType}.`);
  }
  if (!VALID_SHADOWS.has(config.shadowQuality)) {
    errors.push(`Unsupported shadowQuality: ${config.shadowQuality}.`);
  }
  if (!VALID_AO.has(config.aoQuality)) {
    errors.push(`Unsupported aoQuality: ${config.aoQuality}.`);
  }

  // Dimensions
  checkRange(errors, config.worldWidth, 'World width', 32, 65536, true);
  checkRange(errors, config.worldLength, 'World length', 32, 65536, true);
  checkRange(errors, config.worldHeight, 'World height', 32, 1024, true);
  checkRange(errors, config.chunkSize, 'Chunk size', 16, 64, true);
  checkRange(errors, config.voxelSize, 'Voxel size', 0.25, 10);

  if (Number.isInteger(config.chunkSize) && config.chunkSize > 0) {
    if (config.worldWidth % config.chunkSize !== 0) {
      errors.push(`World width (${config.worldWidth}) must be divisible by chunk size (${config.chunkSize}).`);
    }
    if (config.worldLength % config.chunkSize !== 0) {
      errors.push(`World length (${config.worldLength}) must be divisible by chunk size (${config.chunkSize}).`);
    }
    if (config.worldHeight % config.chunkSize !== 0) {
      errors.push(`World height (${config.worldHeight}) must be divisible by chunk size (${config.chunkSize}).`);
    }
  }

  // Terrain
  checkRange(errors, config.seaLevel, 'Sea level', 1, Math.max(2, config.worldHeight - 4), true);
  checkRange(errors, config.baseElevation, 'Base elevation', 2, Math.max(4, config.worldHeight - 4), true);
  checkRange(errors, config.continentalScale, 'Continental scale', 32, 4096);
  checkRange(errors, config.terrainFrequency, 'Terrain frequency', 0.0005, 0.2);
  checkRange(errors, config.terrainRoughness, 'Terrain roughness', 0, 1);
  checkRange(errors, config.mountainIntensity, 'Mountain intensity', 0, 2);
  checkRange(errors, config.mountainFrequency, 'Mountain frequency', 0.0005, 0.1);
  checkRange(errors, config.hillDensity, 'Hill density', 0, 1);
  checkRange(errors, config.valleyIntensity, 'Valley intensity', 0, 1);
  checkRange(errors, config.oceanCoverage, 'Ocean coverage', 0, 0.95);
  checkRange(errors, config.islandFalloff, 'Island falloff', 0, 1);
  checkRange(errors, config.noiseOctaves, 'Noise octaves', 1, 8, true);
  checkRange(errors, config.noisePersistence, 'Noise persistence', 0.1, 0.95);
  checkRange(errors, config.noiseLacunarity, 'Noise lacunarity', 1.2, 4);

  // Environment
  checkRange(errors, config.globalTemperature, 'Global temperature', 0, 1);
  checkRange(errors, config.globalHumidity, 'Global humidity', 0, 1);
  checkRange(errors, config.biomeDiversity, 'Biome diversity', 0, 1);
  checkRange(errors, config.vegetationDensity, 'Vegetation density', 0, 1);
  checkRange(errors, config.treeDensity, 'Tree density', 0, 1);
  checkRange(errors, config.caveFrequency, 'Cave frequency', 0.005, 0.2);
  checkRange(errors, config.caveDensity, 'Cave density', 0, 1);
  checkRange(errors, config.geologicalResourceDensity, 'Geological resource density', 0, 1);

  // Performance
  checkRange(errors, config.renderDistance, 'Render distance', 1, 16, true);
  checkRange(errors, config.chunkGenerationBudget, 'Chunk generation budget', 1, 32, true);
  checkRange(errors, config.maxLoadedChunks, 'Max loaded chunks', 27, 4096, true);
  checkRange(errors, config.workerCount, 'Worker count', 0, 16, true);
  checkRange(errors, config.maxPixelRatio, 'Max pixel ratio', 0.5, 4);

  const minRequiredCache = Math.pow(config.renderDistance * 2 + 1, 2) * Math.max(1, Math.ceil(config.worldHeight / config.chunkSize));
  if (config.maxLoadedChunks < 27) {
    errors.push('Max loaded chunks must be at least 27.');
  } else if (config.maxLoadedChunks < Math.min(minRequiredCache, 64)) {
    errors.push(`Max loaded chunks (${config.maxLoadedChunks}) is too low for render distance ${config.renderDistance}.`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
