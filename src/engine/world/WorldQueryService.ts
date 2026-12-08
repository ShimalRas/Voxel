import type { BiomeId } from '../../types/biome';
import { VoxelId } from '../../types/voxel';
import type { WorldGenerator } from '../generation/WorldGenerator';
import type {
  VoxelQueryResult,
  VoxelReadStatus,
  VoxelTransactionResult,
  VoxelWriteDelta,
  VoxelWriteOp,
  WorldDataStore,
} from './WorldDataStore';

export interface RegionSummary {
  totalVoxels: number;
  solidCount: number;
  liquidCount: number;
  airCount: number;
  editedCount: number;
  outOfBoundsCount: number;
}

export type SurfaceKind = 'generated-terrain' | 'terrain' | 'highest-solid' | 'roof' | 'water';

export interface ColumnSurfaces {
  generatedTerrainY: number;
  terrainY: number | null;
  highestSolidY: number | null;
  roofY: number | null;
  waterY: number | null;
}

interface CachedColumn {
  generator: WorldGenerator;
  editRevision: number;
  materialRevision: number;
  voxels: Uint16Array;
  surfaces: ColumnSurfaces;
  walkable: Map<number, number[]>;
}

/**
 * High-level headless-safe query API over WorldDataStore for simulation,
 * navigation, AI, and tools without coupling callers to chunk loading state.
 */
export class WorldQueryService {
  private readonly store: WorldDataStore;
  private readonly columns = new Map<string, CachedColumn>();

  constructor(store: WorldDataStore) {
    this.store = store;
  }

  getVoxel(wx: number, wy: number, wz: number, allowProceduralFallback = true): VoxelQueryResult {
    return this.store.readVoxel(wx, wy, wz, { allowProceduralFallback });
  }

  setVoxel(wx: number, wy: number, wz: number, voxelId: number): VoxelWriteDelta | null {
    return this.store.writeVoxel(wx, wy, wz, voxelId);
  }

  applyTransaction(writes: ReadonlyArray<VoxelWriteOp>): VoxelTransactionResult {
    return this.store.writeVoxelTransaction(writes);
  }

  /** Returns voxel elevation; terrain excludes vegetation and building materials. */
  getSurfaceHeight(wx: number, wz: number, kind: SurfaceKind = 'terrain'): {
    status: 'available' | 'out-of-bounds'; surfaceY: number | null;
  } {
    if (kind === 'generated-terrain') {
      const info = this.store.sampleColumn(wx, wz);
      return info
        ? { status: 'available', surfaceY: info.surfaceY }
        : { status: 'out-of-bounds', surfaceY: null };
    }
    const col = this.getColumn(wx, wz);
    if (!col) return { status: 'out-of-bounds', surfaceY: null };
    const fields = {
      'generated-terrain': 'generatedTerrainY', terrain: 'terrainY',
      'highest-solid': 'highestSolidY', roof: 'roofY', water: 'waterY',
    } as const;
    return { status: 'available', surfaceY: col.surfaces[fields[kind]] };
  }

  getColumnSurfaces(wx: number, wz: number): {
    status: 'available' | 'out-of-bounds'; surfaces: ColumnSurfaces | null;
  } {
    const col = this.getColumn(wx, wz);
    return col
      ? { status: 'available', surfaces: { ...col.surfaces } }
      : { status: 'out-of-bounds', surfaces: null };
  }

  /** Standing feet elevations for all floors, including caves and buildings. */
  getWalkableSurfaces(wx: number, wz: number, options: {
    minY?: number; maxY?: number; bodyHeight?: number;
  } = {}): { status: 'available' | 'out-of-bounds'; feetY: number[] } {
    const bodyHeight = options.bodyHeight ?? 2;
    if (!Number.isInteger(bodyHeight) || bodyHeight < 1) {
      throw new Error('Walkable surface bodyHeight must be a positive integer.');
    }
    const col = this.getColumn(wx, wz);
    if (!col) return { status: 'out-of-bounds', feetY: [] };
    let feetY = col.walkable.get(bodyHeight);
    if (!feetY) {
      feetY = [];
      for (let y = 1; y + bodyHeight <= col.voxels.length; y++) {
        if (!this.store.voxelRegistry.isCollidable(col.voxels[y - 1])) continue;
        let clear = true;
        for (let dy = 0; dy < bodyHeight; dy++) {
          if (!this.isClearForWalking(col.voxels[y + dy])) {
            clear = false;
            break;
          }
        }
        if (clear) feetY.push(y);
      }
      col.walkable.set(bodyHeight, feetY);
    }
    return {
      status: 'available',
      feetY: feetY.filter((y) => y >= (options.minY ?? 0) && y <= (options.maxY ?? Infinity)),
    };
  }

  getBiome(wx: number, wz: number): {
    status: 'available' | 'out-of-bounds';
    biome: BiomeId | null;
    temperature: number;
    humidity: number;
  } {
    const col = this.store.sampleColumn(wx, wz);
    if (!col) {
      return { status: 'out-of-bounds', biome: null, temperature: 0, humidity: 0 };
    }
    return {
      status: 'available',
      biome: col.biome,
      temperature: col.temperature,
      humidity: col.humidity,
    };
  }

  isOccupied(wx: number, wy: number, wz: number): { status: VoxelReadStatus; occupied: boolean } {
    const res = this.store.readVoxel(wx, wy, wz, { allowProceduralFallback: true });
    if (res.voxelId === null) {
      return { status: res.status, occupied: false };
    }
    return {
      status: res.status,
      occupied: this.store.voxelRegistry.isCollidable(res.voxelId),
    };
  }

  isWalkable(wx: number, wy: number, wz: number): { status: VoxelReadStatus; walkable: boolean } {
    const floor = this.store.readVoxel(wx, wy - 1, wz, { allowProceduralFallback: true });
    if (floor.voxelId === null) return { status: floor.status, walkable: false };
    const feet = this.store.readVoxel(wx, wy, wz, { allowProceduralFallback: true });
    const head = this.store.readVoxel(wx, wy + 1, wz, { allowProceduralFallback: true });
    if (feet.voxelId === null || head.voxelId === null) {
      return { status: feet.voxelId === null ? feet.status : head.status, walkable: false };
    }

    const solidFloor = this.store.voxelRegistry.isCollidable(floor.voxelId);
    const clearBody = this.isClearForWalking(feet.voxelId);
    const clearHead = this.isClearForWalking(head.voxelId);

    return {
      status: floor.status,
      walkable: solidFloor && clearBody && clearHead,
    };
  }

  queryRegion(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
  ): RegionSummary {
    let totalVoxels = 0;
    let solidCount = 0;
    let liquidCount = 0;
    let airCount = 0;
    let editedCount = 0;
    let outOfBoundsCount = 0;

    for (let y = Math.floor(minY); y <= Math.floor(maxY); y++) {
      for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z++) {
        for (let x = Math.floor(minX); x <= Math.floor(maxX); x++) {
          totalVoxels++;
          const res = this.store.readVoxel(x, y, z, { allowProceduralFallback: true });
          if (res.status === 'out-of-bounds' || res.voxelId === null) {
            outOfBoundsCount++;
            continue;
          }
          if (res.source === 'edit') editedCount++;
          if (res.voxelId === VoxelId.Air) airCount++;
          else if (this.store.voxelRegistry.isLiquid(res.voxelId)) liquidCount++;
          else if (this.store.voxelRegistry.isCollidable(res.voxelId)) solidCount++;
        }
      }
    }

    return {
      totalVoxels,
      solidCount,
      liquidCount,
      airCount,
      editedCount,
      outOfBoundsCount,
    };
  }

  private isClearForWalking(id: number): boolean {
    const def = this.store.voxelRegistry.get(id);
    return Boolean(def && def.collision === 'none' && !def.liquid);
  }

  private getColumn(wx: number, wz: number): CachedColumn | null {
    const x = Math.floor(wx), z = Math.floor(wz);
    const info = this.store.sampleColumn(x, z);
    if (!info) return null;
    const key = `${x},${z}`;
    const generator = this.store.getGenerator();
    const editRevision = this.store.editStore.getColumnRevision(x, z);
    const materialRevision = this.store.voxelRegistry.getRevision();
    const cached = this.columns.get(key);
    if (cached && cached.generator === generator && cached.editRevision === editRevision &&
      cached.materialRevision === materialRevision) {
      this.columns.delete(key);
      this.columns.set(key, cached);
      return cached;
    }

    const voxels = new Uint16Array(this.store.getConfig().worldHeight);
    const surfaces: ColumnSurfaces = {
      generatedTerrainY: info.surfaceY, terrainY: null, highestSolidY: null, roofY: null, waterY: null,
    };
    const registry = this.store.voxelRegistry;
    const waterId = registry.resolveNamespacedId('standard:water');
    for (let y = 0; y < voxels.length; y++) {
      const id = this.store.readVoxel(x, y, z).voxelId ?? VoxelId.Air;
      voxels[y] = id;
      const def = registry.get(id);
      if (id === waterId && def?.liquid) surfaces.waterY = y;
      if (def?.collision !== 'solid') continue;
      surfaces.highestSolidY = y;
      if (def.category === 'building') surfaces.roofY = y;
      else if (def.category !== 'vegetation') surfaces.terrainY = y;
    }
    const column: CachedColumn = {
      generator, editRevision, materialRevision, voxels, surfaces, walkable: new Map(),
    };
    if (this.columns.size >= 2048) this.columns.delete(this.columns.keys().next().value!);
    this.columns.delete(key);
    this.columns.set(key, column);
    return column;
  }
}
