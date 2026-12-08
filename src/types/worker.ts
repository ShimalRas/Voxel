import type { ChunkMeshData } from './chunk';
import type { VisualizationMode } from './visualization';
import type { WorldConfig } from './world';

export interface GenerateChunkJob {
  type: 'generate';
  jobId: number;
  epoch: number;
  cx: number;
  cy: number;
  cz: number;
  config: WorldConfig;
}

export interface MeshChunkJob {
  type: 'mesh';
  jobId: number;
  epoch: number;
  cx: number;
  cy: number;
  cz: number;
  chunkSize: number;
  voxelSize: number;
  worldHeight: number;
  aoQuality: WorldConfig['aoQuality'];
  visualizationMode: VisualizationMode;
  config: WorldConfig;
  centerData: Uint16Array;
  posXData: Uint16Array | null;
  negXData: Uint16Array | null;
  posYData: Uint16Array | null;
  negYData: Uint16Array | null;
  posZData: Uint16Array | null;
  negZData: Uint16Array | null;
}

export type WorkerJobRequest = GenerateChunkJob | MeshChunkJob;
export type WorkerJobRequestPayload =
  | Omit<GenerateChunkJob, 'jobId'>
  | Omit<MeshChunkJob, 'jobId'>;

export interface GenerateChunkResponse {
  type: 'generate';
  jobId: number;
  epoch: number;
  cx: number;
  cy: number;
  cz: number;
  data: Uint16Array;
}

export interface MeshChunkResponse {
  type: 'mesh';
  jobId: number;
  epoch: number;
  cx: number;
  cy: number;
  cz: number;
  meshData: ChunkMeshData;
}

export interface WorkerErrorResponse {
  type: 'error';
  jobId: number;
  epoch: number;
  message: string;
}

export type WorkerJobResponse =
  | GenerateChunkResponse
  | MeshChunkResponse
  | WorkerErrorResponse;
