import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import type { WorldConfig } from '../../types/world';
import { extractBoundarySlab, type BoundaryFace } from '../meshing/GreedyMesher';
import type { WorkerPool } from '../workers/WorkerPool';
import type { Chunk } from './Chunk';
import type { ChunkDataStore } from './ChunkDataStore';

/**
 * Coordinates boundary slab extraction and greedy-meshing worker jobs for chunks.
 */
export class ChunkMeshService {
  enqueue(
    chunk: Chunk,
    config: WorldConfig,
    meshColorMode: VisualizationMode,
    epoch: number,
    getCurrentEpoch: () => number,
    dataStore: ChunkDataStore,
    workerPool: WorkerPool,
    onMeshReady: (chunk: Chunk, meshData: ChunkMeshData) => void,
    onChunkEmpty?: (key: string) => void,
  ): void {
    if (chunk.isEmpty) {
      chunk.dirty = false;
      chunk.state = 'RENDERED';
      onChunkEmpty?.(chunk.key);
      return;
    }

    chunk.state = 'MESHING';
    chunk.dirty = false;
    chunk.meshEpoch = epoch;

    const neighborSlab = (
      ox: number,
      oy: number,
      oz: number,
      face: BoundaryFace,
    ): Uint16Array | null => {
      const n = dataStore.get(chunk.cx + ox, chunk.cy + oy, chunk.cz + oz);
      if (
        !n ||
        n.isEmpty ||
        n.state === 'UNLOADED' ||
        n.state === 'QUEUED' ||
        n.state === 'GENERATING'
      ) {
        return null;
      }
      return extractBoundarySlab(n.data, chunk.size, face);
    };

    workerPool.submit(
      {
        type: 'mesh',
        epoch,
        cx: chunk.cx,
        cy: chunk.cy,
        cz: chunk.cz,
        chunkSize: chunk.size,
        voxelSize: config.voxelSize,
        worldHeight: config.worldHeight,
        aoQuality: config.aoQuality,
        visualizationMode: meshColorMode,
        config,
        centerData: chunk.data,
        posXData: neighborSlab(1, 0, 0, 'posX'),
        negXData: neighborSlab(-1, 0, 0, 'negX'),
        posYData: neighborSlab(0, 1, 0, 'posY'),
        negYData: neighborSlab(0, -1, 0, 'negY'),
        posZData: neighborSlab(0, 0, 1, 'posZ'),
        negZData: neighborSlab(0, 0, -1, 'negZ'),
      },
      (res) => {
        if (epoch !== getCurrentEpoch() || res.type !== 'mesh') return;
        const current = dataStore.getByKey(chunk.key);
        if (!current || current.generationEpoch !== epoch) return;

        current.state = 'READY';
        onMeshReady(current, res.meshData);
      },
    );
  }
}
