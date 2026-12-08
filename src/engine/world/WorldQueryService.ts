import type { BiomeId } from '../../types/biome';
import { VoxelId } from '../../types/voxel';
import { defaultVoxelRegistry } from '../voxels/VoxelRegistry';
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

/**
 * High-level headless-safe query API over WorldDataStore for simulation,
 * navigation, AI, and tools without coupling callers to chunk loading state.
 */
export class WorldQueryService {
  private readonly store: WorldDataStore;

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

  getSurfaceHeight(wx: number, wz: number): { status: 'available' | 'out-of-bounds'; surfaceY: number | null } {
    const col = this.store.sampleColumn(wx, wz);
    if (!col) return { status: 'out-of-bounds', surfaceY: null };
    return { status: 'available', surfaceY: col.surfaceY };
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
      occupied: defaultVoxelRegistry.isCollidable(res.voxelId),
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

    const solidFloor = defaultVoxelRegistry.isCollidable(floor.voxelId) && floor.voxelId !== VoxelId.Lava;
    const clearBody = !defaultVoxelRegistry.isCollidable(feet.voxelId) && feet.voxelId !== VoxelId.Lava;
    const clearHead = !defaultVoxelRegistry.isCollidable(head.voxelId) && head.voxelId !== VoxelId.Lava;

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
          else if (defaultVoxelRegistry.isLiquid(res.voxelId)) liquidCount++;
          else if (defaultVoxelRegistry.isCollidable(res.voxelId)) solidCount++;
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
}
