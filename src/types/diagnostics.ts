import type { BiomeId } from './biome';
import type { ChunkCoord } from './chunk';

export type EditTool =
  | 'inspect'
  | 'place'
  | 'remove'
  | 'paint'
  | 'flatten'
  | 'spawn'
  | 'command'
  | 'god';

export type BrushRadius = 0 | 1 | 2;

export interface VoxelHitInfo {
  wx: number;
  wy: number;
  wz: number;
  placeWx: number;
  placeWy: number;
  placeWz: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  voxelId: number;
  chunkCoord: ChunkCoord;
  biome: BiomeId;
  surfaceElevation: number;
  temperature: number;
  humidity: number;
}

export interface EngineDiagnostics {
  fps: number;
  frameTimeMs: number;
  activeChunks: number;
  visibleChunks: number;
  pendingJobs: number;
  renderedTriangles: number;
  drawCalls: number;
  cameraTarget: { x: number; y: number; z: number };
  cameraZoom: number;
  cameraAzimuthDeg: number;
  generationProgress: number;
  editedVoxelCount: number;
  activeFluidCells: number;
  entityCount: number;
  factionCount: number;
  settlementCount: number;
  selectedUnitCount: number;
  simSpeed: number;
  timeOfDay: number;
  canUndo: boolean;
  canRedo: boolean;
  worldTimeTicks: number;
  worldCalendarLabel: string;
  simTickDurationMs: number;
  droppedSimTimeMs: number;
}
