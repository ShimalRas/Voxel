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

  constructor(seed: string) {
    this.seedInt = hashSeed(`${seed}:vegetation`);
  }

  populateChunk(
    cx: number,
    cy: number,
    cz: number,
    chunkSize: number,
    data: Uint16Array,
    config: WorldConfig,
    sampler: ColumnSampler,
  ): void {
    if (config.vegetationDensity <= 0.01) return;

    const minWx = cx * chunkSize;
    const maxWx = minWx + chunkSize - 1;
    const minWy = cy * chunkSize;
    const maxWy = minWy + chunkSize - 1;
    const minWz = cz * chunkSize;
    const maxWz = minWz + chunkSize - 1;

    if (maxWy <= config.seaLevel) return;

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
          minWx,
          minWy,
          minWz,
          chunkSize,
          data,
        );
      }
    }

    // Lightweight deterministic meadow wildflowers across grass columns
    if (config.vegetationDensity > 0.15) {
      for (let lz = 0; lz < chunkSize; lz++) {
        const wz = minWz + lz;
        for (let lx = 0; lx < chunkSize; lx++) {
          const wx = minWx + lx;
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
          const ly = col.surfaceY + 1 - minWy;
          if (ly < 0 || ly >= chunkSize) continue;
          const idx = localToIndex(lx, ly, lz, chunkSize);
          if (data[idx] === VoxelId.Air) {
            data[idx] = VoxelId.Wildflower;
          }
        }
      }
    }
  }

  private setIfInChunk(
    wx: number,
    wy: number,
    wz: number,
    voxelId: number,
    minWx: number,
    minWy: number,
    minWz: number,
    chunkSize: number,
    data: Uint16Array,
  ): void {
    const lx = wx - minWx;
    const ly = wy - minWy;
    const lz = wz - minWz;
    if (lx < 0 || lx >= chunkSize || ly < 0 || ly >= chunkSize || lz < 0 || lz >= chunkSize) {
      return;
    }
    const idx = localToIndex(lx, ly, lz, chunkSize);
    if (
      data[idx] === VoxelId.Air ||
      data[idx] === VoxelId.Wildflower ||
      voxelId === VoxelId.Wood ||
      voxelId === VoxelId.PineWood ||
      voxelId === VoxelId.BirchWood
    ) {
      data[idx] = voxelId;
    }
  }

  private stampVegetation(
    kind: VegetationKind,
    ax: number,
    baseY: number,
    az: number,
    variant: number,
    minWx: number,
    minWy: number,
    minWz: number,
    chunkSize: number,
    data: Uint16Array,
  ): void {
    switch (kind) {
      case 'wildflower': {
        this.setIfInChunk(ax, baseY, az, VoxelId.Wildflower, minWx, minWy, minWz, chunkSize, data);
        break;
      }
      case 'cactus': {
        const h = 2 + Math.floor(variant * 3);
        for (let dy = 0; dy < h; dy++) {
          this.setIfInChunk(ax, baseY + dy, az, VoxelId.Cactus, minWx, minWy, minWz, chunkSize, data);
        }
        if (h >= 3 && variant > 0.45) {
          this.setIfInChunk(ax + 1, baseY + 1, az, VoxelId.Cactus, minWx, minWy, minWz, chunkSize, data);
          this.setIfInChunk(ax + 1, baseY + 2, az, VoxelId.Cactus, minWx, minWy, minWz, chunkSize, data);
        }
        break;
      }
      case 'bush': {
        this.setIfInChunk(ax, baseY, az, VoxelId.Wood, minWx, minWy, minWz, chunkSize, data);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            for (let dy = 0; dy <= 1; dy++) {
              if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
              if (dx === 0 && dy === 0 && dz === 0) continue;
              this.setIfInChunk(ax + dx, baseY + dy, az + dz, VoxelId.Leaves, minWx, minWy, minWz, chunkSize, data);
            }
          }
        }
        break;
      }
      case 'pine': {
        const trunkH = 4 + Math.floor(variant * 3);
        for (let dy = 0; dy < trunkH; dy++) {
          this.setIfInChunk(ax, baseY + dy, az, VoxelId.PineWood, minWx, minWy, minWz, chunkSize, data);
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
              this.setIfInChunk(ax + dx, ly, az + dz, VoxelId.PineLeaves, minWx, minWy, minWz, chunkSize, data);
            }
          }
        }
        break;
      }
      case 'tropical': {
        const trunkH = 5 + Math.floor(variant * 4);
        for (let dy = 0; dy < trunkH; dy++) {
          this.setIfInChunk(ax, baseY + dy, az, VoxelId.Wood, minWx, minWy, minWz, chunkSize, data);
        }
        for (let dy = trunkH - 1; dy <= trunkH + 1; dy++) {
          const r = dy === trunkH + 1 ? 2 : 3;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              const distSq = dx * dx + dz * dz;
              if (distSq > r * r + 1) continue;
              if (dx === 0 && dz === 0 && dy < trunkH) continue;
              this.setIfInChunk(ax + dx, baseY + dy, az + dz, VoxelId.Leaves, minWx, minWy, minWz, chunkSize, data);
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
          this.setIfInChunk(ax, baseY + dy, az, VoxelId.BirchWood, minWx, minWy, minWz, chunkSize, data);
        }
        const crownBase = baseY + trunkH - 1;
        for (let dy = 0; dy <= 2; dy++) {
          const r = dy === 2 ? 1 : 2;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 1) continue;
              if (dx === 0 && dz === 0 && dy === 0) continue;
              this.setIfInChunk(ax + dx, crownBase + dy, az + dz, leafVoxel, minWx, minWy, minWz, chunkSize, data);
            }
          }
        }
        break;
      }
      case 'oak':
      default: {
        const trunkH = 3 + Math.floor(variant * 2);
        for (let dy = 0; dy < trunkH; dy++) {
          this.setIfInChunk(ax, baseY + dy, az, VoxelId.Wood, minWx, minWy, minWz, chunkSize, data);
        }
        const crownBase = baseY + trunkH - 1;
        for (let dy = 0; dy <= 2; dy++) {
          const r = dy === 2 ? 1 : 2;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && dy !== 1) continue;
              if (dx === 0 && dz === 0 && dy === 0) continue;
              this.setIfInChunk(ax + dx, crownBase + dy, az + dz, VoxelId.Leaves, minWx, minWy, minWz, chunkSize, data);
            }
          }
        }
        break;
      }
    }
  }
}
