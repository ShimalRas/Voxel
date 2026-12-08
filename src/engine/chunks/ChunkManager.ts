import type { ChunkMeshData } from '../../types/chunk';
import type { BrushRadius } from '../../types/diagnostics';
import type { VisualizationMode } from '../../types/visualization';
import { VoxelId } from '../../types/voxel';
import type { WorldBounds, WorldConfig } from '../../types/world';
import {
  chunkKey,
  getWorldBounds,
  isWithinWorldBounds,
  worldToChunkCoord,
  worldToLocalCoord,
} from '../coordinates/Coordinates';
import { FluidSimulator } from '../simulation/FluidSimulator';
import { WorkerPool } from '../workers/WorkerPool';
import { VoxelEditStore } from '../world/VoxelEditStore';
import type { WorldDataStore } from '../world/WorldDataStore';
import { Chunk } from './Chunk';
import { ChunkCache } from './ChunkCache';
import { ChunkDataStore } from './ChunkDataStore';
import { ChunkGenerationService } from './ChunkGenerationService';
import { ChunkMeshService } from './ChunkMeshService';
import { ChunkStreamingManager } from './ChunkStreamingManager';

export interface ChunkManagerCallbacks {
  onChunkMeshReady?: (chunk: Chunk, meshData: ChunkMeshData) => void;
  onChunkUnloaded?: (key: string) => void;
}

export interface VoxelDelta {
  wx: number;
  wy: number;
  wz: number;
  prevId: number;
  nextId: number;
}

const MAX_UNDO_HISTORY = 100;

function resolveMeshColorMode(mode: VisualizationMode): VisualizationMode {
  if (mode === 'wireframe' || mode === 'chunk-boundaries' || mode === 'civilization-territories') {
    return 'natural';
  }
  return mode;
}

/**
 * Facade coordinating ChunkDataStore, ChunkGenerationService, ChunkMeshService,
 * ChunkStreamingManager, ChunkCache, undo/redo history, and FluidSimulator.
 * Preserves full v0.1/v0.2 compatibility while backing WorldDataStore.
 */
export class ChunkManager {
  private config: WorldConfig;
  private bounds: WorldBounds;
  private readonly workerPool: WorkerPool;
  readonly editStore: VoxelEditStore;
  readonly fluidSimulator = new FluidSimulator();
  readonly dataStore = new ChunkDataStore();
  readonly cache = new ChunkCache();
  readonly generationService = new ChunkGenerationService();
  readonly meshService = new ChunkMeshService();
  readonly streamingManager = new ChunkStreamingManager();

  private worldDataStore: WorldDataStore | null = null;
  private readonly callbacks: ChunkManagerCallbacks;
  private meshColorMode: VisualizationMode = 'natural';

  private desiredKeys = new Set<string>();
  private epoch = 1;
  private accessTick = 1;

  private readonly undoStack: VoxelDelta[][] = [];
  private readonly redoStack: VoxelDelta[][] = [];

  constructor(
    config: WorldConfig,
    workerPool: WorkerPool,
    editStore: VoxelEditStore,
    callbacks: ChunkManagerCallbacks = {},
    worldDataStore: WorldDataStore | null = null,
  ) {
    this.config = config;
    this.bounds = getWorldBounds(config);
    this.workerPool = workerPool;
    this.editStore = editStore;
    this.callbacks = callbacks;
    this.worldDataStore = worldDataStore;
    this.worldDataStore?.attachChunkDataStore(this.dataStore);
  }

  attachWorldDataStore(store: WorldDataStore | null): void {
    this.worldDataStore = store;
    store?.attachChunkDataStore(this.dataStore);
  }

  getEpoch(): number {
    return this.epoch;
  }

  getConfig(): WorldConfig {
    return this.config;
  }

  getBounds(): WorldBounds {
    return this.bounds;
  }

  getChunk(cx: number, cy: number, cz: number): Chunk | undefined {
    return this.dataStore.get(cx, cy, cz);
  }

  getChunkByKey(key: string): Chunk | undefined {
    return this.dataStore.getByKey(key);
  }

  getLoadedChunks(): IterableIterator<Chunk> {
    return this.dataStore.values();
  }

  getLoadedChunkCount(): number {
    return this.dataStore.getSize();
  }

  getDesiredChunkCount(): number {
    return this.desiredKeys.size;
  }

  getReadyOrRenderedCount(): number {
    let count = 0;
    for (const chunk of this.dataStore.values()) {
      if (chunk.state === 'READY' || chunk.state === 'RENDERED') {
        count++;
      }
    }
    return count;
  }

  getPendingJobCount(): number {
    let localPending = 0;
    for (const chunk of this.dataStore.values()) {
      if (chunk.state === 'QUEUED' || chunk.state === 'GENERATING' || chunk.state === 'MESHING') {
        localPending++;
      }
    }
    return Math.max(localPending, this.workerPool.getPendingCount());
  }

  getGenerationProgress(): number {
    if (this.desiredKeys.size === 0) return 1;
    let done = 0;
    for (const key of this.desiredKeys) {
      const ch = this.dataStore.getByKey(key);
      if (ch && (ch.state === 'READY' || ch.state === 'RENDERED')) {
        done++;
      }
    }
    return done / this.desiredKeys.size;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  setVisualizationMode(mode: VisualizationMode): void {
    const nextColorMode = resolveMeshColorMode(mode);
    if (this.meshColorMode === nextColorMode) return;
    this.meshColorMode = nextColorMode;
    this.markAllDirty();
  }

  markAllDirty(): void {
    this.dataStore.markAllDirty();
  }

  resetWorld(newConfig: WorldConfig, clearEdits = true): void {
    this.epoch++;
    this.workerPool.cancelEpoch(this.epoch);
    this.workerPool.setWorkerCount(newConfig.workerCount);

    for (const key of this.dataStore.keys()) {
      this.callbacks.onChunkUnloaded?.(key);
    }
    this.dataStore.clear();
    this.desiredKeys.clear();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.fluidSimulator.clear();

    if (clearEdits) {
      this.editStore.clear();
    }

    this.config = newConfig;
    this.bounds = getWorldBounds(newConfig);
    this.worldDataStore?.reset(newConfig, clearEdits);
  }

  /**
   * Read a voxel in integer world coordinates from currently loaded chunks.
   */
  getVoxel(wx: number, wy: number, wz: number): number | undefined {
    const S = this.config.chunkSize;
    const cx = worldToChunkCoord(wx, S);
    const cy = worldToChunkCoord(wy, S);
    const cz = worldToChunkCoord(wz, S);
    const chunk = this.getChunk(cx, cy, cz);
    if (!chunk) return undefined;
    if (chunk.state === 'UNLOADED' || chunk.state === 'QUEUED' || chunk.state === 'GENERATING') {
      return undefined;
    }

    const lx = worldToLocalCoord(wx, S);
    const ly = worldToLocalCoord(wy, S);
    const lz = worldToLocalCoord(wz, S);
    return chunk.get(lx, ly, lz);
  }

  /**
   * Modify a single voxel in world coordinates, recording an undoable transaction.
   */
  setVoxel(wx: number, wy: number, wz: number, voxelId: number): boolean {
    return this.applyBrush(wx, wy, wz, 0, voxelId, false) > 0;
  }

  /**
   * Apply a spherical brush edit centered at (wx, wy, wz) with radius 0 (1x1), 1 (3x3), or 2 (5x5).
   * Returns number of voxels actually changed.
   */
  applyBrush(
    centerWx: number,
    centerWy: number,
    centerWz: number,
    radius: BrushRadius,
    voxelId: number,
    protectBedrock = true,
  ): number {
    const deltas: VoxelDelta[] = [];
    const rSq = radius * radius + (radius > 0 ? 0.5 : 0);

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (radius > 0 && dx * dx + dy * dy + dz * dz > rSq) continue;

          const wx = centerWx + dx;
          const wy = centerWy + dy;
          const wz = centerWz + dz;

          if (!isWithinWorldBounds(wx, wy, wz, this.bounds)) continue;

          const currentId = this.getVoxel(wx, wy, wz);
          if (currentId === undefined || currentId === voxelId) continue;
          if (protectBedrock && currentId === VoxelId.Bedrock) continue;

          if (this.applySingleVoxelInternal(wx, wy, wz, voxelId)) {
            deltas.push({ wx, wy, wz, prevId: currentId, nextId: voxelId });
          }
        }
      }
    }

    if (deltas.length > 0) {
      this.undoStack.push(deltas);
      if (this.undoStack.length > MAX_UNDO_HISTORY) {
        this.undoStack.shift();
      }
      this.redoStack.length = 0;
    }

    return deltas.length;
  }

  /**
   * Replaces existing non-Air/non-Bedrock solid blocks inside brush radius with voxelId.
   */
  applyPaint(
    centerWx: number,
    centerWy: number,
    centerWz: number,
    radius: BrushRadius,
    voxelId: number,
  ): number {
    const deltas: VoxelDelta[] = [];
    const rSq = radius * radius + (radius > 0 ? 0.5 : 0);

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (radius > 0 && dx * dx + dy * dy + dz * dz > rSq) continue;
          const wx = centerWx + dx;
          const wy = centerWy + dy;
          const wz = centerWz + dz;
          if (!isWithinWorldBounds(wx, wy, wz, this.bounds)) continue;

          const currentId = this.getVoxel(wx, wy, wz);
          if (
            currentId === undefined ||
            currentId === VoxelId.Air ||
            currentId === VoxelId.Bedrock ||
            currentId === voxelId
          ) {
            continue;
          }

          if (this.applySingleVoxelInternal(wx, wy, wz, voxelId)) {
            deltas.push({ wx, wy, wz, prevId: currentId, nextId: voxelId });
          }
        }
      }
    }

    if (deltas.length > 0) {
      this.undoStack.push(deltas);
      if (this.undoStack.length > MAX_UNDO_HISTORY) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    return deltas.length;
  }

  /**
   * Flattens terrain columns within horizontal brush radius to targetWy.
   */
  applyFlatten(
    centerWx: number,
    targetWy: number,
    centerWz: number,
    radius: BrushRadius,
    fillVoxelId: number,
  ): number {
    const deltas: VoxelDelta[] = [];
    const r = Math.max(1, radius + 1);
    const rSq = r * r + 0.5;

    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > rSq) continue;
        const wx = centerWx + dx;
        const wz = centerWz + dz;

        for (let wy = Math.max(1, targetWy - 3); wy <= Math.min(this.bounds.maxY, targetWy + 6); wy++) {
          if (!isWithinWorldBounds(wx, wy, wz, this.bounds)) continue;
          const currentId = this.getVoxel(wx, wy, wz);
          if (currentId === undefined || currentId === VoxelId.Bedrock) continue;

          const desiredId = wy <= targetWy ? (currentId === VoxelId.Air ? fillVoxelId : currentId) : VoxelId.Air;
          if (currentId === desiredId) continue;

          if (this.applySingleVoxelInternal(wx, wy, wz, desiredId)) {
            deltas.push({ wx, wy, wz, prevId: currentId, nextId: desiredId });
          }
        }
      }
    }

    if (deltas.length > 0) {
      this.undoStack.push(deltas);
      if (this.undoStack.length > MAX_UNDO_HISTORY) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    return deltas.length;
  }

  undo(): boolean {
    const deltas = this.undoStack.pop();
    if (!deltas || deltas.length === 0) return false;

    for (let i = deltas.length - 1; i >= 0; i--) {
      const d = deltas[i];
      this.applySingleVoxelInternal(d.wx, d.wy, d.wz, d.prevId);
    }
    this.redoStack.push(deltas);
    return true;
  }

  redo(): boolean {
    const deltas = this.redoStack.pop();
    if (!deltas || deltas.length === 0) return false;

    for (let i = 0; i < deltas.length; i++) {
      const d = deltas[i];
      this.applySingleVoxelInternal(d.wx, d.wy, d.wz, d.nextId);
    }
    this.undoStack.push(deltas);
    return true;
  }

  /**
   * Used by FluidSimulator & simulation writes without polluting user undo history.
   */
  setVoxelFromSimulation(wx: number, wy: number, wz: number, voxelId: number): boolean {
    return this.applySingleVoxelInternal(wx, wy, wz, voxelId, false);
  }

  stepPhysics(tick: number): void {
    this.fluidSimulator.step(tick, this);
  }

  private applySingleVoxelInternal(
    wx: number,
    wy: number,
    wz: number,
    voxelId: number,
    notifyFluid = true,
  ): boolean {
    if (!isWithinWorldBounds(wx, wy, wz, this.bounds)) {
      return false;
    }

    const S = this.config.chunkSize;
    const cx = worldToChunkCoord(wx, S);
    const cy = worldToChunkCoord(wy, S);
    const cz = worldToChunkCoord(wz, S);
    const chunk = this.getChunk(cx, cy, cz);
    if (!chunk || chunk.state === 'UNLOADED' || chunk.state === 'QUEUED' || chunk.state === 'GENERATING') {
      if (!notifyFluid) {
        this.editStore.setVoxel(wx, wy, wz, voxelId, S);
        return true;
      }
      return false;
    }

    const lx = worldToLocalCoord(wx, S);
    const ly = worldToLocalCoord(wy, S);
    const lz = worldToLocalCoord(wz, S);
    const prevId = chunk.get(lx, ly, lz);
    if (prevId === voxelId) return false;

    this.editStore.setVoxel(wx, wy, wz, voxelId, S);
    chunk.set(lx, ly, lz, voxelId);
    if (voxelId !== VoxelId.Air) {
      chunk.isEmpty = false;
    } else {
      chunk.isEmpty = this.dataStore.checkChunkEmpty(chunk.data);
    }
    chunk.modified = true;
    chunk.dirty = true;
    chunk.touch(++this.accessTick);

    if (lx === 0) this.dataStore.markNeighborDirty(cx - 1, cy, cz);
    if (lx === S - 1) this.dataStore.markNeighborDirty(cx + 1, cy, cz);
    if (ly === 0) this.dataStore.markNeighborDirty(cx, cy - 1, cz);
    if (ly === S - 1) this.dataStore.markNeighborDirty(cx, cy + 1, cz);
    if (lz === 0) this.dataStore.markNeighborDirty(cx, cy, cz - 1);
    if (lz === S - 1) this.dataStore.markNeighborDirty(cx, cy, cz + 1);

    if (notifyFluid) {
      this.fluidSimulator.notifyBlockChanged(wx, wy, wz, prevId, voxelId, this);
    }

    return true;
  }

  markChunkRendered(key: string): void {
    const chunk = this.dataStore.getByKey(key);
    if (chunk && chunk.state === 'READY') {
      chunk.state = 'RENDERED';
    }
  }

  /**
   * Stream chunks around camera target (wx, wz), process dirty meshes, and evict distant chunks.
   */
  update(cameraTargetWx: number, cameraTargetWz: number): void {
    const plan = this.streamingManager.planFrame(
      cameraTargetWx,
      cameraTargetWz,
      this.config,
      this.bounds,
      this.dataStore,
      this.workerPool,
      () => ++this.accessTick,
    );

    this.desiredKeys = plan.desiredKeys;

    for (const coord of plan.chunksToGenerate) {
      this.enqueueGenerate(coord.cx, coord.cy, coord.cz);
    }

    for (const chunk of plan.chunksToMesh) {
      this.enqueueMesh(chunk);
    }

    this.cache.evictExcess(
      this.dataStore,
      this.desiredKeys,
      plan.centerCx,
      plan.centerCz,
      this.config.renderDistance,
      this.config.maxLoadedChunks,
      (key) => this.callbacks.onChunkUnloaded?.(key),
    );
  }

  /**
   * Synchronously generate and mesh a specific chunk coordinate (useful for deterministic unit tests).
   */
  requestChunkSync(cx: number, cy: number, cz: number): Chunk {
    const key = chunkKey(cx, cy, cz);
    if (!this.dataStore.has(key)) {
      this.enqueueGenerate(cx, cy, cz);
    }
    const chunk = this.dataStore.getByKey(key)!;
    if (chunk.state === 'GENERATED' || chunk.dirty) {
      this.enqueueMesh(chunk);
    }
    return chunk;
  }

  private enqueueGenerate(cx: number, cy: number, cz: number): void {
    this.generationService.enqueue(
      cx,
      cy,
      cz,
      this.config,
      this.epoch,
      () => this.epoch,
      () => ++this.accessTick,
      this.dataStore,
      this.workerPool,
      this.editStore,
    );
  }

  private enqueueMesh(chunk: Chunk): void {
    this.meshService.enqueue(
      chunk,
      this.config,
      this.meshColorMode,
      this.epoch,
      () => this.epoch,
      this.dataStore,
      this.workerPool,
      (readyChunk, meshData) => {
        this.callbacks.onChunkMeshReady?.(readyChunk, meshData);
      },
      (emptyKey) => this.callbacks.onChunkUnloaded?.(emptyKey),
    );
  }
}
