import type { ChunkCoord } from '../../types/chunk';
import type { WorldBounds, WorldConfig } from '../../types/world';
import { chunkKey, worldToChunkCoord } from '../coordinates/Coordinates';
import type { WorkerPool } from '../workers/WorkerPool';
import type { Chunk } from './Chunk';
import type { ChunkDataStore } from './ChunkDataStore';

export interface StreamingPlan {
  centerCx: number;
  centerCz: number;
  desiredKeys: Set<string>;
  chunksToGenerate: ChunkCoord[];
  chunksToMesh: Chunk[];
}

/**
 * Computes camera-prioritized chunk streaming sets and respects generation/meshing budgets.
 */
export class ChunkStreamingManager {
  planFrame(
    cameraTargetWx: number,
    cameraTargetWz: number,
    config: WorldConfig,
    bounds: WorldBounds,
    dataStore: ChunkDataStore,
    workerPool: WorkerPool,
    nextAccessTick: () => number,
  ): StreamingPlan {
    const S = config.chunkSize;
    const centerCx = Math.max(
      bounds.minChunkX,
      Math.min(bounds.maxChunkX, worldToChunkCoord(Math.round(cameraTargetWx), S)),
    );
    const centerCz = Math.max(
      bounds.minChunkZ,
      Math.min(bounds.maxChunkZ, worldToChunkCoord(Math.round(cameraTargetWz), S)),
    );

    const r = config.renderDistance;
    const minCx = Math.max(bounds.minChunkX, centerCx - r);
    const maxCx = Math.min(bounds.maxChunkX, centerCx + r);
    const minCz = Math.max(bounds.minChunkZ, centerCz - r);
    const maxCz = Math.min(bounds.maxChunkZ, centerCz + r);

    const desiredKeys = new Set<string>();
    const missingCoords: Array<{ coord: ChunkCoord; distSq: number }> = [];

    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const dx = cx - centerCx;
        const dz = cz - centerCz;
        const horizDistSq = dx * dx + dz * dz;
        if (horizDistSq > r * r + 2) continue;

        for (let cy = bounds.minChunkY; cy <= bounds.maxChunkY; cy++) {
          const key = chunkKey(cx, cy, cz);
          desiredKeys.add(key);

          const existing = dataStore.getByKey(key);
          if (!existing) {
            missingCoords.push({
              coord: { cx, cy, cz },
              distSq: horizDistSq * 10 + cy,
            });
          } else {
            existing.touch(nextAccessTick());
          }
        }
      }
    }

    missingCoords.sort((a, b) => a.distSq - b.distSq);

    const chunksToGenerate: ChunkCoord[] = [];
    const genBudget = config.chunkGenerationBudget;
    for (const item of missingCoords) {
      if (chunksToGenerate.length >= genBudget) break;
      if (workerPool.getPendingCount() > genBudget * 4) break;
      chunksToGenerate.push(item.coord);
    }

    const meshBudget = Math.max(2, config.chunkGenerationBudget);
    const meshCandidates: Array<{ chunk: Chunk; distSq: number }> = [];

    for (const key of desiredKeys) {
      const chunk = dataStore.getByKey(key);
      if (!chunk) continue;
      if (
        chunk.state === 'GENERATED' ||
        (chunk.dirty && (chunk.state === 'READY' || chunk.state === 'RENDERED'))
      ) {
        const dx = chunk.cx - centerCx;
        const dz = chunk.cz - centerCz;
        meshCandidates.push({ chunk, distSq: dx * dx + dz * dz });
      }
    }

    meshCandidates.sort((a, b) => a.distSq - b.distSq);
    const chunksToMesh = meshCandidates.slice(0, meshBudget).map((m) => m.chunk);

    return {
      centerCx,
      centerCz,
      desiredKeys,
      chunksToGenerate,
      chunksToMesh,
    };
  }
}
