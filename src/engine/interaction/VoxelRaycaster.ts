import * as THREE from 'three';
import { VoxelId } from '../../types/voxel';
import type { ChunkManager } from '../chunks/ChunkManager';
import { worldToChunkCoord } from '../coordinates/Coordinates';

export interface RaycastVoxelResult {
  wx: number;
  wy: number;
  wz: number;
  placeWx: number;
  placeWy: number;
  placeWz: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  voxelId: number;
  chunkCoord: { cx: number; cy: number; cz: number };
}

/**
 * 3D DDA voxel traversal raycaster against loaded chunks.
 */
export class VoxelRaycaster {
  private readonly raycaster = new THREE.Raycaster();

  raycast(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    chunkManager: ChunkManager,
    includeLiquids = false,
  ): RaycastVoxelResult | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const { origin, direction } = this.raycaster.ray;

    const config = chunkManager.getConfig();
    const voxelSize = config.voxelSize;
    const S = config.chunkSize;
    const bounds = chunkManager.getBounds();

    // Convert ray origin to voxel grid units
    let rx = origin.x / voxelSize;
    let ry = origin.y / voxelSize;
    let rz = origin.z / voxelSize;
    const dx = direction.x;
    const dy = direction.y;
    const dz = direction.z;

    // Intersect ray with world vertical slab [0, worldHeight] to skip empty air above sky
    let tStart = 0;
    let tEnd = 3600;

    if (Math.abs(dy) > 1e-6) {
      const t0 = (bounds.minY - 1 - ry) / dy;
      const t1 = (bounds.maxY + 2 - ry) / dy;
      const tNear = Math.min(t0, t1);
      const tFar = Math.max(t0, t1);
      tStart = Math.max(tStart, tNear);
      tEnd = Math.min(tEnd, tFar);
    }

    if (tStart > tEnd) return null;

    rx += dx * tStart;
    ry += dy * tStart;
    rz += dz * tStart;

    let vx = Math.floor(rx);
    let vy = Math.floor(ry);
    let vz = Math.floor(rz);

    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : 1e30;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : 1e30;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : 1e30;

    let tMaxX = dx !== 0 ? ((dx > 0 ? vx + 1 - rx : rx - vx) * tDeltaX) : 1e30;
    let tMaxY = dy !== 0 ? ((dy > 0 ? vy + 1 - ry : ry - vy) * tDeltaY) : 1e30;
    let tMaxZ = dz !== 0 ? ((dz > 0 ? vz + 1 - rz : rz - vz) * tDeltaZ) : 1e30;

    let nx = 0;
    let ny = 0;
    let nz = 0;
    let traveled = 0;
    const maxTravel = tEnd - tStart;

    for (let i = 0; i < 2400 && traveled <= maxTravel; i++) {
      if (vy >= bounds.minY && vy <= bounds.maxY) {
        const voxelId = chunkManager.getVoxel(vx, vy, vz);
        if (
          voxelId !== undefined &&
          voxelId !== VoxelId.Air &&
          (includeLiquids || voxelId !== VoxelId.Water)
        ) {
          return {
            wx: vx,
            wy: vy,
            wz: vz,
            placeWx: vx + nx,
            placeWy: vy + ny,
            placeWz: vz + nz,
            normalX: nx,
            normalY: ny,
            normalZ: nz,
            voxelId,
            chunkCoord: {
              cx: worldToChunkCoord(vx, S),
              cy: worldToChunkCoord(vy, S),
              cz: worldToChunkCoord(vz, S),
            },
          };
        }
      }

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          traveled = tMaxX;
          vx += stepX;
          tMaxX += tDeltaX;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else {
          traveled = tMaxZ;
          vz += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          traveled = tMaxY;
          vy += stepY;
          tMaxY += tDeltaY;
          nx = 0;
          ny = -stepY;
          nz = 0;
        } else {
          traveled = tMaxZ;
          vz += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      }
    }

    return null;
  }
}
