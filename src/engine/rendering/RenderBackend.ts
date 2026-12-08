import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import type { WorldConfig } from '../../types/world';

export interface RenderStats {
  triangles: number;
  drawCalls: number;
  visibleChunks: number;
}

/**
 * Abstraction separating simulation runtime from concrete WebGL/WebGPU renderers.
 */
export interface RenderBackend {
  readonly isHeadless: boolean;
  upsertChunkMesh(chunkKey: string, meshData: ChunkMeshData): void;
  removeChunkMesh(chunkKey: string): void;
  clearAllChunks(): void;
  setTimeOfDay(timeOfDay: number): void;
  setVisualizationMode(mode: VisualizationMode): void;
  applyConfigSettings(config: WorldConfig): void;
  resize(width: number, height: number): void;
  render(camera?: unknown): void;
  getStats(camera?: unknown): RenderStats;
  dispose(): void;
}

/**
 * No-op RenderBackend for Node.js, Vitest, and dedicated server headless execution.
 */
export class NullRenderBackend implements RenderBackend {
  readonly isHeadless = true;
  private mountedMeshes = 0;

  upsertChunkMesh(): void {
    this.mountedMeshes++;
  }

  removeChunkMesh(): void {
    this.mountedMeshes = Math.max(0, this.mountedMeshes - 1);
  }

  clearAllChunks(): void {
    this.mountedMeshes = 0;
  }

  setTimeOfDay(): void {}
  setVisualizationMode(): void {}
  applyConfigSettings(): void {}
  resize(): void {}
  render(): void {}

  getStats(): RenderStats {
    return {
      triangles: 0,
      drawCalls: 0,
      visibleChunks: this.mountedMeshes,
    };
  }

  dispose(): void {
    this.mountedMeshes = 0;
  }
}
