import type { WorldBounds, WorldConfig } from '../../types/world';
import { VoxelId } from '../../types/voxel';
import type { ChunkDataStore } from '../chunks/ChunkDataStore';
import {
  getWorldBounds,
  isWithinWorldBounds,
  worldToChunkCoord,
  worldToLocalCoord,
} from '../coordinates/Coordinates';
import { WorldGenerator, type ColumnDiagnosticInfo } from '../generation/WorldGenerator';
import { defaultVoxelRegistry, type VoxelRegistry } from '../voxels/VoxelRegistry';
import { VoxelEditStore } from './VoxelEditStore';

export type VoxelReadStatus = 'available' | 'procedural' | 'pending' | 'out-of-bounds';

export interface VoxelQueryResult {
  status: VoxelReadStatus;
  voxelId: number | null;
  source: 'edit' | 'chunk' | 'procedural' | 'none';
}

export interface VoxelWriteOp {
  wx: number;
  wy: number;
  wz: number;
  voxelId: number;
}

export interface VoxelWriteDelta {
  wx: number;
  wy: number;
  wz: number;
  prevId: number | null;
  nextId: number;
}

export interface VoxelTransactionResult {
  committed: boolean;
  reason?: string;
  appliedCount: number;
  deltas: VoxelWriteDelta[];
}

/**
 * Authoritative world data layer independent of Three.js & rendering.
 * Combines deterministic procedural base terrain with sparse persistent edits
 * and optional loaded chunk buffers, distinguishing available, procedural, pending,
 * and out-of-bounds voxel states explicitly.
 */
export class WorldDataStore {
  private config: WorldConfig;
  private bounds: WorldBounds;
  private generator: WorldGenerator;
  readonly editStore: VoxelEditStore;
  private chunkDataStore: ChunkDataStore | null;

  constructor(
    config: WorldConfig,
    editStore: VoxelEditStore = new VoxelEditStore(),
    chunkDataStore: ChunkDataStore | null = null,
    readonly voxelRegistry: VoxelRegistry = defaultVoxelRegistry,
  ) {
    this.config = structuredClone(config);
    this.bounds = getWorldBounds(this.config);
    this.generator = new WorldGenerator(this.config);
    this.editStore = editStore;
    this.chunkDataStore = chunkDataStore;
  }

  attachChunkDataStore(store: ChunkDataStore | null): void {
    this.chunkDataStore = store;
  }

  getConfig(): WorldConfig {
    return this.config;
  }

  getBounds(): WorldBounds {
    return this.bounds;
  }

  getGenerator(): WorldGenerator {
    return this.generator;
  }

  reset(newConfig: WorldConfig, clearEdits = true): void {
    this.config = structuredClone(newConfig);
    this.bounds = getWorldBounds(this.config);
    this.generator = new WorldGenerator(this.config);
    if (clearEdits) {
      this.editStore.clear();
    }
  }

  /**
   * Reads voxel state at integer coordinates with explicit availability status.
   * Never silently coerces unavailable or out-of-bounds coordinates to Air.
   */
  readVoxel(
    wx: number,
    wy: number,
    wz: number,
    options: { allowProceduralFallback?: boolean } = {},
  ): VoxelQueryResult {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);

    if (!isWithinWorldBounds(ix, iy, iz, this.bounds)) {
      return { status: 'out-of-bounds', voxelId: null, source: 'none' };
    }

    const S = this.config.chunkSize;
    const edited = this.editStore.getVoxel(ix, iy, iz, S);
    if (edited !== undefined) {
      return { status: 'available', voxelId: edited, source: 'edit' };
    }

    if (this.chunkDataStore) {
      const cx = worldToChunkCoord(ix, S);
      const cy = worldToChunkCoord(iy, S);
      const cz = worldToChunkCoord(iz, S);
      const chunk = this.chunkDataStore.get(cx, cy, cz);
      if (chunk) {
        if (chunk.state === 'GENERATED' || chunk.state === 'MESHING' || chunk.state === 'READY' || chunk.state === 'RENDERED') {
          const lx = worldToLocalCoord(ix, S);
          const ly = worldToLocalCoord(iy, S);
          const lz = worldToLocalCoord(iz, S);
          return { status: 'available', voxelId: chunk.get(lx, ly, lz), source: 'chunk' };
        }
        if (options.allowProceduralFallback === false) {
          return { status: 'pending', voxelId: null, source: 'none' };
        }
      }
    }

    if (options.allowProceduralFallback === false) {
      return { status: 'pending', voxelId: null, source: 'none' };
    }

    const baseId = this.generator.sampleBaseVoxel(ix, iy, iz);
    return { status: 'procedural', voxelId: baseId, source: 'procedural' };
  }

  /**
   * Authoritatively modifies a voxel in EditStore (always succeeds within bounds)
   * and synchronizes any loaded ChunkDataStore buffer + dirty neighbors.
   */
  writeVoxel(wx: number, wy: number, wz: number, voxelId: number): VoxelWriteDelta | null {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (!this.isValidMaterial(voxelId) || !isWithinWorldBounds(ix, iy, iz, this.bounds)) {
      return null;
    }

    const prevRead = this.readVoxel(ix, iy, iz, { allowProceduralFallback: true });
    if (prevRead.voxelId === voxelId) {
      return null;
    }

    const S = this.config.chunkSize;
    this.editStore.setVoxel(ix, iy, iz, voxelId, S);

    if (this.chunkDataStore) {
      const cx = worldToChunkCoord(ix, S);
      const cy = worldToChunkCoord(iy, S);
      const cz = worldToChunkCoord(iz, S);
      const chunk = this.chunkDataStore.get(cx, cy, cz);
      if (chunk && (chunk.state === 'GENERATED' || chunk.state === 'MESHING' || chunk.state === 'READY' || chunk.state === 'RENDERED')) {
        const lx = worldToLocalCoord(ix, S);
        const ly = worldToLocalCoord(iy, S);
        const lz = worldToLocalCoord(iz, S);
        chunk.set(lx, ly, lz, voxelId);
        if (voxelId !== VoxelId.Air) {
          chunk.isEmpty = false;
        } else {
          chunk.isEmpty = this.chunkDataStore.checkChunkEmpty(chunk.data);
        }
        chunk.modified = true;
        chunk.dirty = true;

        if (lx === 0) this.chunkDataStore.markNeighborDirty(cx - 1, cy, cz);
        if (lx === S - 1) this.chunkDataStore.markNeighborDirty(cx + 1, cy, cz);
        if (ly === 0) this.chunkDataStore.markNeighborDirty(cx, cy - 1, cz);
        if (ly === S - 1) this.chunkDataStore.markNeighborDirty(cx, cy + 1, cz);
        if (lz === 0) this.chunkDataStore.markNeighborDirty(cx, cy, cz - 1);
        if (lz === S - 1) this.chunkDataStore.markNeighborDirty(cx, cy, cz + 1);
      }
    }

    return {
      wx: ix,
      wy: iy,
      wz: iz,
      prevId: prevRead.voxelId,
      nextId: voxelId,
    };
  }

  /**
   * Atomically validates bounds for all writes in a batch before applying any modification.
   */
  writeVoxelTransaction(writes: ReadonlyArray<VoxelWriteOp>): VoxelTransactionResult {
    for (const w of writes) {
      if (!this.isValidMaterial(w.voxelId)) {
        return { committed: false, reason: `Invalid material ID: ${w.voxelId}`, appliedCount: 0, deltas: [] };
      }
      const ix = Math.floor(w.wx);
      const iy = Math.floor(w.wy);
      const iz = Math.floor(w.wz);
      if (!isWithinWorldBounds(ix, iy, iz, this.bounds)) {
        return {
          committed: false,
          reason: `Transaction aborted: (${ix}, ${iy}, ${iz}) is out of world bounds`,
          appliedCount: 0,
          deltas: [],
        };
      }
    }

    const deltas: VoxelWriteDelta[] = [];
    for (const w of writes) {
      const delta = this.writeVoxel(w.wx, w.wy, w.wz, w.voxelId);
      if (delta) deltas.push(delta);
    }

    return {
      committed: true,
      appliedCount: deltas.length,
      deltas,
    };
  }

  sampleColumn(wx: number, wz: number): ColumnDiagnosticInfo | null {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    if (!Number.isFinite(ix) || !Number.isFinite(iz) ||
      ix < this.bounds.minX || ix > this.bounds.maxX || iz < this.bounds.minZ || iz > this.bounds.maxZ) {
      return null;
    }
    return this.generator.sampleColumnInfo(ix, iz);
  }

  private isValidMaterial(voxelId: number): boolean {
    return Number.isInteger(voxelId) && voxelId >= 0 && voxelId <= 65535 && Boolean(this.voxelRegistry.get(voxelId));
  }
}
