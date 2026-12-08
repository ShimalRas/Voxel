import type * as THREE from 'three';
import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import type { WorldConfig } from '../../types/world';
import type { SceneRenderer } from './SceneRenderer';
import type { RenderBackend, RenderStats } from './RenderBackend';

/**
 * Browser Three.js implementation of RenderBackend delegating to SceneRenderer.
 */
export class ThreeRenderAdapter implements RenderBackend {
  readonly isHeadless = false;
  readonly sceneRenderer: SceneRenderer;

  constructor(sceneRenderer: SceneRenderer) {
    this.sceneRenderer = sceneRenderer;
  }

  upsertChunkMesh(chunkKey: string, meshData: ChunkMeshData): void {
    this.sceneRenderer.upsertChunkMesh(chunkKey, meshData);
  }

  removeChunkMesh(chunkKey: string): void {
    this.sceneRenderer.removeChunkMesh(chunkKey);
  }

  clearAllChunks(): void {
    this.sceneRenderer.clearAllChunks();
  }

  setTimeOfDay(timeOfDay: number): void {
    this.sceneRenderer.setTimeOfDay(timeOfDay);
  }

  setVisualizationMode(mode: VisualizationMode): void {
    this.sceneRenderer.setVisualizationMode(mode);
  }

  applyConfigSettings(config: WorldConfig): void {
    this.sceneRenderer.applyConfigSettings(config);
  }

  resize(width: number, height: number): void {
    this.sceneRenderer.resize(width, height);
  }

  render(camera?: THREE.Camera): void {
    if (camera) {
      this.sceneRenderer.render(camera);
    }
  }

  getStats(camera?: THREE.Camera): RenderStats {
    const raw = this.sceneRenderer.getRenderStats();
    return {
      triangles: raw.triangles,
      drawCalls: raw.drawCalls,
      visibleChunks: camera ? this.sceneRenderer.getVisibleChunkCount(camera) : 0,
    };
  }

  dispose(): void {
    this.sceneRenderer.dispose();
  }
}
