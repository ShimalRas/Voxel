import type { ChunkCoord } from '../../types/chunk';
import type { WorldBounds, WorldConfig } from '../../types/world';

/**
 * Convert an integer world coordinate along one axis to its chunk coordinate.
 * Uses floor division so negative coordinates map symmetrically (e.g., -1 -> -1).
 */
export function worldToChunkCoord(worldCoord: number, chunkSize: number): number {
  return Math.floor(worldCoord / chunkSize);
}

/**
 * Convert an integer world coordinate along one axis to a local voxel coordinate [0, chunkSize - 1].
 * Avoids JS negative modulo and strips -0.
 */
export function worldToLocalCoord(worldCoord: number, chunkSize: number): number {
  const mod = ((worldCoord % chunkSize) + chunkSize) % chunkSize;
  return mod === 0 ? 0 : mod;
}

/**
 * Convert chunk coordinate and local voxel coordinate back to integer world coordinate.
 */
export function chunkAndLocalToWorld(
  chunkCoord: number,
  localCoord: number,
  chunkSize: number,
): number {
  return chunkCoord * chunkSize + localCoord;
}

/**
 * Flatten 3D local chunk coordinates [0, S-1]^3 into a 1D Uint16Array index.
 * Memory layout: X fastest, Z second, Y slowest (columnar horizontal slices).
 */
export function localToIndex(
  lx: number,
  ly: number,
  lz: number,
  chunkSize: number,
): number {
  return lx + chunkSize * (lz + chunkSize * ly);
}

/**
 * Unpack a 1D chunk voxel index back into local (lx, ly, lz) coordinates.
 */
export function indexToLocal(
  index: number,
  chunkSize: number,
): { lx: number; ly: number; lz: number } {
  const slice = chunkSize * chunkSize;
  const ly = Math.floor(index / slice);
  const rem = index - ly * slice;
  const lz = Math.floor(rem / chunkSize);
  const lx = rem - lz * chunkSize;
  return { lx, ly, lz };
}

/**
 * Convert world voxel coordinates to floating-point Three.js render coordinates.
 */
export function worldToRenderCoord(
  wx: number,
  wy: number,
  wz: number,
  voxelSize: number,
): { x: number; y: number; z: number } {
  return {
    x: wx * voxelSize,
    y: wy * voxelSize,
    z: wz * voxelSize,
  };
}

/**
 * Convert floating-point render coordinates to integer world voxel coordinates.
 */
export function renderToWorldCoord(
  rx: number,
  ry: number,
  rz: number,
  voxelSize: number,
): { wx: number; wy: number; wz: number } {
  return {
    wx: Math.floor(rx / voxelSize),
    wy: Math.floor(ry / voxelSize),
    wz: Math.floor(rz / voxelSize),
  };
}

/**
 * Canonical string key for a chunk coordinate.
 */
export function chunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}

/**
 * Parse a canonical chunk key back into ChunkCoord.
 */
export function parseChunkKey(key: string): ChunkCoord {
  const parts = key.split(',');
  return {
    cx: Number(parts[0]),
    cy: Number(parts[1]),
    cz: Number(parts[2]),
  };
}

/**
 * Compute centered horizontal world bounds [minX..maxX], [minZ..maxZ] and vertical [0..height-1],
 * along with inclusive chunk coordinate ranges.
 */
export function getWorldBounds(config: Pick<WorldConfig, 'worldWidth' | 'worldLength' | 'worldHeight' | 'chunkSize'>): WorldBounds {
  const minX = -Math.floor(config.worldWidth / 2);
  const maxX = minX + config.worldWidth - 1;
  const minZ = -Math.floor(config.worldLength / 2);
  const maxZ = minZ + config.worldLength - 1;
  const minY = 0;
  const maxY = config.worldHeight - 1;

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    minChunkX: worldToChunkCoord(minX, config.chunkSize),
    maxChunkX: worldToChunkCoord(maxX, config.chunkSize),
    minChunkY: 0,
    maxChunkY: worldToChunkCoord(maxY, config.chunkSize),
    minChunkZ: worldToChunkCoord(minZ, config.chunkSize),
    maxChunkZ: worldToChunkCoord(maxZ, config.chunkSize),
  };
}

/**
 * Check whether an integer world coordinate lies inside logical world bounds.
 */
export function isWithinWorldBounds(
  wx: number,
  wy: number,
  wz: number,
  bounds: WorldBounds,
): boolean {
  return (
    wx >= bounds.minX &&
    wx <= bounds.maxX &&
    wy >= bounds.minY &&
    wy <= bounds.maxY &&
    wz >= bounds.minZ &&
    wz <= bounds.maxZ
  );
}
