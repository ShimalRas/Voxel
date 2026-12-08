import type { Chunk } from './Chunk';
import type { ChunkDataStore } from './ChunkDataStore';

/**
 * Enforces distance-based unloading and bounded LRU cache limits across loaded chunks.
 */
export class ChunkCache {
  evictExcess(
    dataStore: ChunkDataStore,
    desiredKeys: ReadonlySet<string>,
    centerCx: number,
    centerCz: number,
    renderDistance: number,
    maxLoadedChunks: number,
    onUnload: (key: string) => void,
  ): void {
    const unloadRadiusSq = (renderDistance + 2) * (renderDistance + 2);

    for (const [key, chunk] of dataStore.entries()) {
      if (desiredKeys.has(key)) continue;
      if (chunk.state === 'GENERATING' || chunk.state === 'MESHING') continue;

      const dx = chunk.cx - centerCx;
      const dz = chunk.cz - centerCz;
      if (dx * dx + dz * dz > unloadRadiusSq) {
        this.unloadChunk(dataStore, key, onUnload);
      }
    }

    if (dataStore.getSize() <= maxLoadedChunks) return;

    const evictable: Chunk[] = [];
    for (const [key, chunk] of dataStore.entries()) {
      if (desiredKeys.has(key)) continue;
      if (chunk.state === 'GENERATING' || chunk.state === 'MESHING') continue;
      evictable.push(chunk);
    }

    evictable.sort((a, b) => a.lastAccessed - b.lastAccessed);
    const excess = dataStore.getSize() - maxLoadedChunks;
    for (let i = 0; i < Math.min(excess, evictable.length); i++) {
      this.unloadChunk(dataStore, evictable[i].key, onUnload);
    }
  }

  unloadChunk(
    dataStore: ChunkDataStore,
    key: string,
    onUnload: (key: string) => void,
  ): void {
    const chunk = dataStore.getByKey(key);
    if (!chunk) return;
    chunk.state = 'UNLOADED';
    dataStore.delete(key);
    onUnload(key);
  }
}
