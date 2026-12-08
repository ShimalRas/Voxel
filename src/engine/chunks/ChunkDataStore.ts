import { VoxelId } from '../../types/voxel';
import { chunkKey } from '../coordinates/Coordinates';
import type { Chunk } from './Chunk';

const NEIGHBOR_OFFSETS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/**
 * Owns in-memory generated Chunk buffers, dirty flags, and neighbor boundary invalidation.
 */
export class ChunkDataStore {
  private readonly chunks = new Map<string, Chunk>();

  get(cx: number, cy: number, cz: number): Chunk | undefined {
    return this.chunks.get(chunkKey(cx, cy, cz));
  }

  getByKey(key: string): Chunk | undefined {
    return this.chunks.get(key);
  }

  has(key: string): boolean {
    return this.chunks.has(key);
  }

  set(key: string, chunk: Chunk): void {
    this.chunks.set(key, chunk);
  }

  delete(key: string): boolean {
    return this.chunks.delete(key);
  }

  values(): IterableIterator<Chunk> {
    return this.chunks.values();
  }

  entries(): IterableIterator<[string, Chunk]> {
    return this.chunks.entries();
  }

  keys(): IterableIterator<string> {
    return this.chunks.keys();
  }

  getSize(): number {
    return this.chunks.size;
  }

  clear(): void {
    this.chunks.clear();
  }

  checkChunkEmpty(data: Uint16Array): boolean {
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== VoxelId.Air) return false;
    }
    return true;
  }

  markNeighborDirty(cx: number, cy: number, cz: number): void {
    const neighbor = this.get(cx, cy, cz);
    if (
      neighbor &&
      !neighbor.isEmpty &&
      (neighbor.state === 'GENERATED' || neighbor.state === 'READY' || neighbor.state === 'RENDERED')
    ) {
      neighbor.dirty = true;
    }
  }

  markAllNeighborsDirty(cx: number, cy: number, cz: number): void {
    for (const [ox, oy, oz] of NEIGHBOR_OFFSETS) {
      this.markNeighborDirty(cx + ox, cy + oy, cz + oz);
    }
  }

  markAllDirty(): void {
    for (const chunk of this.chunks.values()) {
      if (
        !chunk.isEmpty &&
        (chunk.state === 'GENERATED' || chunk.state === 'READY' || chunk.state === 'RENDERED')
      ) {
        chunk.dirty = true;
      }
    }
  }
}
