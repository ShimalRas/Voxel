import type { BiomeId } from '../../../types/biome';
import { VoxelId } from '../../../types/voxel';
import type { WorldConfig } from '../../../types/world';
import { localToIndex } from '../../coordinates/Coordinates';
import { getBiomeDefinition } from '../biomes/BiomeClassifier';
import { hash2D, hashSeed } from '../noise/PRNG';

export type VegetationKind =
  | 'oak'
  | 'birch'
  | 'blossom'
  | 'pine'
  | 'tropical'
  | 'bush'
  | 'cactus'
  | 'wildflower';

const CELL_SIZE = 7;
const MAX_CANOPY_RADIUS = 3;
const MAX_TREE_HEIGHT = 11;
const MAX_CACHED_COLUMNS = 4096;
type Placement = { voxelId: number; onlyAir: boolean };
type PlaceVoxel = (wx: number, wy: number, wz: number, voxelId: number, onlyAir?: boolean) => void;

function canReplace(previous: number, next: number, onlyAir = false): boolean {
  return previous === VoxelId.Air || (!onlyAir && (
    previous === VoxelId.Wildflower || next === VoxelId.Wood ||
    next === VoxelId.PineWood || next === VoxelId.BirchWood
  ));
}

export interface ColumnSampler {
  getSurfaceInfo(wx: number, wz: number): {
    surfaceY: number;
    biome: BiomeId;
    hasSurfaceCave: boolean;
  };
}

/**
 * Stage H: Deterministic cross-chunk vegetation generator.
 * Generates multi-species trees (oak, birch, blossom, pine, tropical), bushes, ribbed cacti,
 * and wildflowers consistently across chunk boundaries regardless of generation order.
 */
export class VegetationGenerator {
  private readonly seedInt: number;
  private readonly columns = new Map<string, Map<number, Placement[]>>();
  private cachedConfig: WorldConfig | null = null;
  private cachedSampler: ColumnSampler | null = null;

  constructor(seed: string) {
    this.seedInt = hashSeed(`${seed}:vegetation`);
  }

  /** Samples only intersecting vegetation cells; caches sparse stamp operations per column. */
  sampleVoxel(
    wx: number, wy: number, wz: number, baseVoxel: number,
    config: WorldConfig, sampler: ColumnSampler,
  ): number {
    if (config.vegetationDensity <= 0.01 || wy <= config.seaLevel) return baseVoxel;
    if (this.cachedConfig !== config || this.cachedSampler !== sampler) {
      this.columns.clear();
      this.cachedConfig = config;
      this.cachedSampler = sampler;
    }
    const key = wx + ',' + wz;
    let column = this.columns.get(key);
    if (!column) {
      column = new Map();
      const stamps = column;
      this.populateRegion(wx, 0, wz, wx, config.worldHeight - 1, wz, config, sampler,
        (x, y, z, voxelId, onlyAir = false) => {
          if (x !== wx || z !== wz || y < 0 || y >= config.worldHeight) return;
          const placements = stamps.get(y) ?? [];
          placements.push({ voxelId, onlyAir });
          stamps.set(y, placements);
        });
      if (this.columns.size >= MAX_CACHED_COLUMNS) {
        this.columns.delete(this.columns.keys().next().value!);
      }
    } else {
      this.columns.delete(key);
    }
    this.columns.set(key, column);
    let voxel = baseVoxel;
    for (const placement of column.get(wy) ?? []) {
      if (canReplace(voxel, placement.voxelId, placement.onlyAir)) voxel = placement.voxelId;
    }
    return voxel;
  }

  populateChunk(
    cx: number, cy: number, cz: number, chunkSize: number, data: Uint16Array,
    config: WorldConfig, sampler: ColumnSampler,
  ): void {
    const minWx = cx * chunkSize;
    const minWy = cy * chunkSize;
    const minWz = cz * chunkSize;
    this.populateRegion(minWx, minWy, minWz,
      minWx + chunkSize - 1, minWy + chunkSize - 1, minWz + chunkSize - 1,
      config, sampler, (wx, wy, wz, voxelId, onlyAir = false) => {
        const lx = wx - minWx, ly = wy - minWy, lz = wz - minWz;
        if (lx < 0 || lx >= chunkSize || ly < 0 || ly >= chunkSize || lz < 0 || lz >= chunkSize) return;
        if (wy < 0 || wy >= config.worldHeight) return;
        if (config.boundaryType === 'void' && (
          wx < -Math.floor(config.worldWidth / 2) || wx >= Math.ceil(config.worldWidth / 2) ||
          wz < -Math.floor(config.worldLength / 2) || wz >= Math.ceil(config.worldLength / 2)
        )) return;
        const index = localToIndex(lx, ly, lz, chunkSize);
        if (canReplace(data[index], voxelId, onlyAir)) data[index] = voxelId;
      });
  }

  /** Both point and chunk evaluation use this ordering and the same shape stamps. */
  private populateRegion(
    minWx: number, minWy: number, minWz: number,
    maxWx: number, maxWy: number, maxWz: number,
    config: WorldConfig, sampler: ColumnSampler, place: PlaceVoxel,
  ): void {
    if (config.vegetationDensity <= 0.01 || maxWy <= config.seaLevel) return;

    const minCellX = Math.floor((minWx - MAX_CANOPY_RADIUS) / CELL_SIZE);
    const maxCellX = Math.floor((maxWx + MAX_CANOPY_RADIUS) / CELL_SIZE);
    const minCellZ = Math.floor((minWz - MAX_CANOPY_RADIUS) / CELL_SIZE);
    const maxCellZ = Math.floor((maxWz + MAX_CANOPY_RADIUS) / CELL_SIZE);

    for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
      for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
        const rx = hash2D(this.seedInt ^ 0x9e3779b9, cellX, cellZ);
        const rz = hash2D(this.seedInt ^ 0x85ebca6b, cellX, cellZ);
        const anchorWx = cellX * CELL_SIZE + 1 + Math.floor(rx * (CELL_SIZE - 2));
        const anchorWz = cellZ * CELL_SIZE + 1 + Math.floor(rz * (CELL_SIZE - 2));

        const info = sampler.getSurfaceInfo(anchorWx, anchorWz);
        const { surfaceY, biome, hasSurfaceCave } = info;

        if (hasSurfaceCave || surfaceY <= config.seaLevel || surfaceY >= config.worldHeight - MAX_TREE_HEIGHT) {
          continue;
        }
        if (surfaceY + MAX_TREE_HEIGHT < minWy || surfaceY + 1 > maxWy) {
          continue;
        }

        const biomeDef = getBiomeDefinition(biome);
        const spawnRoll = hash2D(this.seedInt ^ 0xc2b2ae35, cellX, cellZ);
        const kindRoll = hash2D(this.seedInt ^ 0x27d4eb2f, cellX, cellZ);
        const variantRoll = hash2D(this.seedInt ^ 0x165667b1, cellX, cellZ);

        const treeChance = Math.min(
          0.88,
          0.34 * config.vegetationDensity * config.treeDensity * biomeDef.treeDensityMultiplier,
        );
        const bushChance = Math.min(0.65, 0.22 * config.vegetationDensity * biomeDef.bushDensityMultiplier);

        let kind: VegetationKind | null = null;
        if (biome === 'desert') {
          if (spawnRoll < treeChance * 0.75 + bushChance * 0.4) {
            kind = 'cactus';
          }
        } else if (spawnRoll < treeChance) {
          if (biome === 'taiga' || biome === 'tundra' || biome === 'mountain') {
            kind = 'pine';
          } else if (biome === 'tropical_rainforest' || (biome === 'swamp' && kindRoll > 0.4)) {
            kind = 'tropical';
          } else if (biome === 'savanna' && kindRoll > 0.5) {
            kind = 'tropical';
          } else if (
            (biome === 'temperate_forest' || biome === 'plains' || biome === 'grassland') &&
            kindRoll > 0.88
          ) {
            kind = 'blossom';
          } else if (
            (biome === 'temperate_forest' || biome === 'dense_forest' || biome === 'plains') &&
            kindRoll > 0.52
          ) {
            kind = 'birch';
          } else {
            kind = 'oak';
          }
        } else if (spawnRoll < treeChance + bushChance * 0.55) {
          kind = 'bush';
        } else if (
          (biome === 'plains' ||
            biome === 'grassland' ||
            biome === 'temperate_forest' ||
            biome === 'tropical_rainforest') &&
          spawnRoll < treeChance + bushChance * 0.55 + 0.22 * config.vegetationDensity
        ) {
          kind = 'wildflower';
        }

        if (!kind) continue;

        this.stampVegetation(
          kind,
          anchorWx,
          surfaceY + 1,
          anchorWz,
          variantRoll,
          place,
        );
      }
    }

    // Lightweight deterministic meadow wildflowers across grass columns
    if (config.vegetationDensity > 0.15) {
      for (let wz = minWz; wz <= maxWz; wz++) {
        for (let wx = minWx; wx <= maxWx; wx++) {
          const fRoll = hash2D(this.seedInt ^ 0x517cc1b7, wx, wz);
          if (fRoll > 0.045 * config.vegetationDensity) continue;

          const col = sampler.getSurfaceInfo(wx, wz);
          if (col.hasSurfaceCave || col.surfaceY <= config.seaLevel) continue;
          if (
            col.biome !== 'plains' &&
            col.biome !== 'grassland' &&
            col.biome !== 'temperate_forest'
          ) {
            continue;
          }
          const wy = col.surfaceY + 1;
          if (wy < minWy || wy > maxWy) continue;
          place(wx, wy, wz, VoxelId.Wildflower, true);
        }
      }
    }
  }

  private stampVegetation(
    kind: VegetationKind,
    ax: number,
    baseY: number,
    az: number,
    variant: number,
    place: PlaceVoxel,
  ): void {
    switch (kind) {
      case 'wildflower': {
        place(ax, baseY, az, VoxelId.Wildflower);
        break;
      }
      case 'cactus': {
        const h = 2 + Math.floor(variant * 3);
        for (let dy = 0; dy < h; dy++) {
          place(ax, baseY + dy, az, VoxelId.Cactus);
        }
        if (h >= 3 && variant > 0.45) {
          place(ax + 1, baseY + 1, az, VoxelId.Cactus);
          place(ax + 1, baseY + 2, az, VoxelId.Cactus);
        }
        break;
      }
      case 'bush': {
        place(ax, baseY, az, VoxelId.Wood);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            for (let dy = 0; dy <= 1; dy++) {
              if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
              if (dx === 0 && dy === 0 && dz === 0) continue;
              place(ax + dx, baseY + dy, az + dz, VoxelId.Leaves);
            }
          }
        }
        break;
      }
      case 'pine': {
        const trunkH = 4 + Math.floor(variant * 3);
        for (let dy = 0; dy < trunkH; dy++) {
          place(ax, baseY + dy, az, VoxelId.PineWood);
        }
        const layers = [
          { dy: 2, r: 2 },
          { dy: 3, r: 2 },
          { dy: 4, r: 1 },
          { dy: 5, r: 1 },
          { dy: trunkH, r: 0 },
        ];
        for (const layer of layers) {
          const ly = baseY + Math.min(layer.dy, trunkH + 1);
          for (let dx = -layer.r; dx <= layer.r; dx++) {
            for (let dz = -layer.r; dz <= layer.r; dz++) {
              if (Math.abs(dx) + Math.abs(dz) > layer.r + 1) continue;
              if (dx === 0 && dz === 0 && ly < baseY + trunkH) continue;
              place(ax + dx, ly, az + dz, VoxelId.PineLeaves);
            }
          }
        }
        break;
      }
      case 'tropical': {
        const trunkH = 5 + Math.floor(variant * 4);
        for (let dy = 0; dy < trunkH; dy++) {
          place(ax, baseY + dy, az, VoxelId.Wood);
        }
        for (let dy = trunkH - 1; dy <= trunkH + 1; dy++) {
          const r = dy === trunkH + 1 ? 2 : 3;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              const distSq = dx * dx + dz * dz;
              if (distSq > r * r + 1) continue;
              if (dx === 0 && dz === 0 && dy < trunkH) continue;
              place(ax + dx, baseY + dy, az + dz, VoxelId.Leaves);
            }
          }
        }
        break;
      }
      case 'birch':
      case 'blossom': {
        const trunkH = 4 + Math.floor(variant * 2);
        const leafVoxel = kind === 'blossom' ? VoxelId.BlossomLeaves : VoxelId.Leaves;
        for (let dy = 0; dy < trunkH; dy++) {
          place(ax, baseY + dy, az, VoxelId.BirchWood);
        }
        const crownBase = baseY + trunkH - 1;
        for (let dy = 0; dy <= 2; dy++) {
          const r = dy === 2 ? 1 : 2;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 1) continue;
              if (dx === 0 && dz === 0 && dy === 0) continue;
              place(ax + dx, crownBase + dy, az + dz, leafVoxel);
            }
          }
        }
        break;
      }
      case 'oak':
      default: {
        const trunkH = 3 + Math.floor(variant * 2);
        for (let dy = 0; dy < trunkH; dy++) {
          place(ax, baseY + dy, az, VoxelId.Wood);
        }
        const crownBase = baseY + trunkH - 1;
        for (let dy = 0; dy <= 2; dy++) {
          const r = dy === 2 ? 1 : 2;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 1) continue;
              if (dx === 0 && dz === 0 && dy === 0) continue;
              place(ax + dx, crownBase + dy, az + dz, VoxelId.Leaves);
            }
          }
        }
        break;
      }
    }
  }
}
