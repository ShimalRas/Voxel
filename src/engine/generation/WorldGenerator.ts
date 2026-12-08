import type { BiomeId } from '../../types/biome';
import { VoxelId } from '../../types/voxel';
import type { WorldConfig } from '../../types/world';
import { getWorldBounds, isWithinWorldBounds, localToIndex } from '../coordinates/Coordinates';
import { classifyBiome } from './biomes/BiomeClassifier';
import { CaveGenerator } from './caves/CaveGenerator';
import { ClimateGenerator } from './climate/ClimateGenerator';
import { GeologyGenerator } from './geology/GeologyGenerator';
import { HydrologyGenerator } from './hydrology/HydrologyGenerator';
import { ElevationGenerator } from './terrain/ElevationGenerator';
import { VegetationGenerator, type ColumnSampler } from './vegetation/VegetationGenerator';

export interface ColumnDiagnosticInfo {
  readonly surfaceY: number;
  readonly biome: BiomeId;
  readonly temperature: number;
  readonly humidity: number;
}

/**
 * Orchestrates Stages A-H of the deterministic procedural world generation pipeline.
 * Pure TypeScript with zero DOM/Three.js dependencies (safe for Web Workers & Vitest).
 */
export class WorldGenerator {
  readonly config: WorldConfig;
  private readonly elevation: ElevationGenerator;
  private readonly climate: ClimateGenerator;
  private readonly geology: GeologyGenerator;
  private readonly hydrology: HydrologyGenerator;
  private readonly caves: CaveGenerator;
  private readonly vegetation: VegetationGenerator;
  private readonly columns = new Map<string, ColumnDiagnosticInfo>();
  private readonly vegetationSampler: ColumnSampler = {
    getSurfaceInfo: (wx, wz) => {
      const info = this.sampleColumnInfo(wx, wz);
      return {
        surfaceY: info.surfaceY,
        biome: info.biome,
        hasSurfaceCave: this.caves.isCaveAir(wx, info.surfaceY, wz, info.surfaceY, this.config),
      };
    },
  };

  constructor(config: WorldConfig) {
    this.config = config;
    this.elevation = new ElevationGenerator(config.seed);
    this.climate = new ClimateGenerator(config.seed);
    this.geology = new GeologyGenerator(config.seed);
    this.hydrology = new HydrologyGenerator();
    this.caves = new CaveGenerator(config.seed);
    this.vegetation = new VegetationGenerator(config.seed);
  }

  sampleColumnInfo(wx: number, wz: number): ColumnDiagnosticInfo {
    const key = `${wx},${wz}`;
    const cached = this.columns.get(key);
    if (cached) {
      this.columns.delete(key);
      this.columns.set(key, cached);
      return cached;
    }
    const elev = this.elevation.sample(wx, wz, this.config);
    const clim = this.climate.sample(wx, wz, elev.surfaceY, this.config);
    const biome = classifyBiome(elev.surfaceY, clim.temperature, clim.humidity, this.config);
    const info = Object.freeze({
      surfaceY: elev.surfaceY,
      biome,
      temperature: clim.temperature,
      humidity: clim.humidity,
    });
    if (this.columns.size >= 8192) this.columns.delete(this.columns.keys().next().value!);
    this.columns.set(key, info);
    return info;
  }

  /**
   * Deterministically evaluates the procedural base terrain voxel at any coordinate
   * without requiring a full 32^3 chunk buffer or active WebGL renderer.
   */
  sampleBaseVoxel(wx: number, wy: number, wz: number): number {
    wx = Math.floor(wx);
    wy = Math.floor(wy);
    wz = Math.floor(wz);
    const bounds = getWorldBounds(this.config);
    if (!isWithinWorldBounds(wx, wy, wz, bounds)) {
      return VoxelId.Air;
    }
    const info = this.sampleColumnInfo(wx, wz);
    const terrain = this.sampleTerrainVoxel(wx, wy, wz, info);
    return this.vegetation.sampleVoxel(wx, wy, wz, terrain, this.config, this.vegetationSampler);
  }

  private sampleTerrainVoxel(wx: number, wy: number, wz: number, info: ColumnDiagnosticInfo): number {
    if (wy <= info.surfaceY) {
      const voxelId = this.geology.sampleVoxel(wx, wy, wz, info.surfaceY, info.biome, this.config);
      if (
        voxelId !== VoxelId.Bedrock &&
        this.caves.isCaveAir(wx, wy, wz, info.surfaceY, this.config)
      ) {
        return wy <= 3 && info.surfaceY > 18 ? VoxelId.Lava : VoxelId.Air;
      }
      return voxelId;
    }
    if (wy <= this.config.seaLevel) {
      // Match the established chunk column precision, including the freezing threshold.
      return this.hydrology.sampleWaterVoxel(wy, info.surfaceY, Math.fround(info.temperature), info.biome, this.config);
    }
    return VoxelId.Air;
  }

  generateChunkData(cx: number, cy: number, cz: number): Uint16Array {
    const S = this.config.chunkSize;
    const data = new Uint16Array(S * S * S);
    const bounds = getWorldBounds(this.config);

    const minWx = cx * S;
    const minWy = cy * S;
    const minWz = cz * S;

    // Cache column info across the S x S footprint of the chunk
    const surfaceHeights = new Int32Array(S * S);
    const temps = new Float32Array(S * S);
    const biomes: BiomeId[] = new Array(S * S);
    let maxSurfaceY = 0;

    for (let lz = 0; lz < S; lz++) {
      const wz = minWz + lz;
      for (let lx = 0; lx < S; lx++) {
        const wx = minWx + lx;
        const colIdx = lx + lz * S;
        const info = this.sampleColumnInfo(wx, wz);
        surfaceHeights[colIdx] = info.surfaceY;
        if (info.surfaceY > maxSurfaceY) {
          maxSurfaceY = info.surfaceY;
        }
        temps[colIdx] = info.temperature;
        biomes[colIdx] = info.biome;
      }
    }

    // Fast-path pure sky chunks strictly above terrain, sea level, and max canopy height
    if (minWy > this.config.seaLevel && minWy > maxSurfaceY + 12) {
      // Canopies anchored on higher terrain just outside the chunk can still intersect it.
      this.vegetation.populateChunk(cx, cy, cz, S, data, this.config, this.vegetationSampler);
      return data;
    }

    // Populate base geological strata, sea-level hydrology, and 3D caves
    for (let ly = 0; ly < S; ly++) {
      const wy = minWy + ly;
      for (let lz = 0; lz < S; lz++) {
        const wz = minWz + lz;
        for (let lx = 0; lx < S; lx++) {
          const wx = minWx + lx;

          if (
            this.config.boundaryType === 'void' &&
            !isWithinWorldBounds(wx, wy, wz, bounds)
          ) {
            continue;
          }

          if (wy < 0 || wy >= this.config.worldHeight) {
            continue;
          }

          const colIdx = lx + lz * S;
          const surfaceY = surfaceHeights[colIdx];
          const biome = biomes[colIdx];
          const temp = temps[colIdx];

          data[localToIndex(lx, ly, lz, S)] = this.sampleTerrainVoxel(wx, wy, wz, {
            surfaceY, biome, temperature: temp, humidity: 0,
          });
        }
      }
    }

    // Stage H: Cross-chunk deterministic vegetation
    this.vegetation.populateChunk(cx, cy, cz, S, data, this.config, this.vegetationSampler);

    return data;
  }
}
