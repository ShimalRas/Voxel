import type { WorldConfig } from '../types/world';
import { WORLD_SIZE_PRESETS } from './presets';

const defaultPreset = WORLD_SIZE_PRESETS.medium;

export function createDefaultWorldConfig(): WorldConfig {
  return {
    // General
    worldName: 'Aethelgard Prime',
    seed: 'aethelgard-2026',
    preset: 'medium',
    worldWidth: defaultPreset.width,
    worldLength: defaultPreset.length,
    worldHeight: defaultPreset.height,
    voxelSize: 1,
    chunkSize: 32,
    boundaryType: 'ocean',
    generationType: 'continents',
    generatorVersion: '1.0.0',

    // Terrain
    baseElevation: 38,
    seaLevel: 34,
    continentalScale: 360,
    terrainFrequency: 0.0085,
    terrainRoughness: 0.52,
    mountainIntensity: 0.72,
    mountainFrequency: 0.0042,
    hillDensity: 0.58,
    valleyIntensity: 0.38,
    oceanCoverage: 0.42,
    islandFalloff: 0.65,
    noiseOctaves: 5,
    noisePersistence: 0.5,
    noiseLacunarity: 2.05,

    // Environmental
    globalTemperature: 0.54,
    globalHumidity: 0.55,
    biomeDiversity: 0.75,
    vegetationDensity: 0.65,
    treeDensity: 0.55,
    caveFrequency: 0.032,
    caveDensity: 0.28,
    geologicalResourceDensity: 0.5, // Reserved for Phase 2

    // Performance
    renderDistance: 4,
    chunkGenerationBudget: 4,
    maxLoadedChunks: 640,
    workerCount: 2,
    shadowQuality: 'medium',
    aoQuality: 'high',
    maxPixelRatio: 2,
  };
}

export function generateRandomSeed(): string {
  const prefixes = ['terra', 'verdant', 'solis', 'kryo', 'aeris', 'mythos', 'veldt', 'valkyr'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const code = Math.floor(100000 + Math.random() * 899999);
  return `${prefix}-${code}`;
}
