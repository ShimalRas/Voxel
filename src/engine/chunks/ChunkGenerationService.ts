import type { WorldConfig } from '../../types/world';
import { chunkKey } from '../coordinates/Coordinates';
import type { WorkerPool } from '../workers/WorkerPool';
import type { VoxelEditStore } from '../world/VoxelEditStore';
import { Chunk } from './Chunk';
import type { ChunkDataStore } from './ChunkDataStore';

/**
 * Dispatches asynchronous chunk generation jobs to WorkerPool with epoch cancellation,
 * merges persistent edits from VoxelEditStore, and notifies neighbor chunks.
 */
export class ChunkGenerationService {
  enqueue(
    cx: number,
    cy: number,
    cz: number,
    config: WorldConfig,
    epoch: number,
    getCurrentEpoch: () => number,
    nextAccessTick: () => number,
    dataStore: ChunkDataStore,
    workerPool: WorkerPool,
    editStore: VoxelEditStore,
    onChunkGenerated?: (chunk: Chunk) => void,
  ): Chunk | undefined {
    const key = chunkKey(cx, cy, cz);
    if (dataStore.has(key)) return dataStore.getByKey(key);

    const chunk = new Chunk(cx, cy, cz, config.chunkSize, nextAccessTick());
    chunk.state = 'QUEUED';
    chunk.generationEpoch = epoch;
    dataStore.set(key, chunk);

    chunk.state = 'GENERATING';

    workerPool.submit(
      {
        type: 'generate',
        epoch,
        cx,
        cy,
        cz,
        config,
      },
      (res) => {
        if (epoch !== getCurrentEpoch() || res.type === 'error') {
          if (res.type === 'error' && epoch === getCurrentEpoch()) {
            dataStore.delete(key);
          }
          return;
        }
        if (res.type !== 'generate') return;
        const current = dataStore.getByKey(key);
        if (!current || current.generationEpoch !== epoch) return;

        current.data = res.data;
        if (editStore.applyToChunkData(key, current.data)) {
          current.modified = true;
        }

        current.isEmpty = dataStore.checkChunkEmpty(current.data);
        current.touch(nextAccessTick());

        if (current.isEmpty) {
          current.state = 'RENDERED';
          current.dirty = false;
          onChunkGenerated?.(current);
          return;
        }

        current.state = 'GENERATED';
        current.dirty = true;
        dataStore.markAllNeighborsDirty(cx, cy, cz);
        onChunkGenerated?.(current);
      },
    );

    return chunk;
  }
}
