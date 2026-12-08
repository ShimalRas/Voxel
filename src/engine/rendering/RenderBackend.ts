import type * as THREE from 'three';
import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import type { WorldConfig } from '../../types/world';
import type { SceneRenderer } from './SceneRenderer';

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
