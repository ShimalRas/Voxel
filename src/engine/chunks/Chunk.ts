import type { ChunkState } from '../../types/chunk';
import { chunkKey, localToIndex } from '../coordinates/Coordinates';

export class Chunk {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly key: string;
  readonly size: number;

  data: Uint16Array;
  state: ChunkState = 'UNLOADED';
  isEmpty = false;
  modified = false;
  dirty = false;
  lastAccessed: number;
  generationEpoch = 0;
  meshEpoch = 0;

  constructor(cx: number, cy: number, cz: number, size: number, timestamp = Date.now()) {
    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.size = size;
    this.key = chunkKey(cx, cy, cz);
    this.data = new Uint16Array(size * size * size);
    this.lastAccessed = timestamp;
  }

  get(lx: number, ly: number, lz: number): number {
    return this.data[localToIndex(lx, ly, lz, this.size)];
  }

  set(lx: number, ly: number, lz: number, voxelId: number): void {
    this.data[localToIndex(lx, ly, lz, this.size)] = voxelId;
  }

  touch(timestamp = Date.now()): void {
    this.lastAccessed = timestamp;
  }
}
