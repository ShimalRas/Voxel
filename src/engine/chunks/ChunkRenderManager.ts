import type { ChunkMeshData } from '../../types/chunk';
import type { Chunk } from './Chunk';

export interface ChunkRenderTarget {
  upsertChunkMesh(chunkKey: string, meshData: ChunkMeshData): void;
  removeChunkMesh(chunkKey: string): void;
}

/**
 * Decouples chunk mesh upload & eviction notifications from Three.js.
 */
export class ChunkRenderManager {
  private target: ChunkRenderTarget | null;

  constructor(target: ChunkRenderTarget | null = null) {
    this.target = target;
  }

  setTarget(target: ChunkRenderTarget | null): void {
    this.target = target;
  }

  handleMeshReady(chunk: Chunk, meshData: ChunkMeshData): void {
    this.target?.upsertChunkMesh(chunk.key, meshData);
    if (chunk.state === 'READY') {
      chunk.state = 'RENDERED';
    }
  }

  handleChunkUnloaded(key: string): void {
    this.target?.removeChunkMesh(key);
  }
}
