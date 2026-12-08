import {
  chunkKey,
  localToIndex,
  worldToChunkCoord,
  worldToLocalCoord,
} from '../coordinates/Coordinates';

export interface SerializedChunkEdits {
  key: string;
  entries: Array<[number, number]>;
}

/**
 * Sparse storage for user voxel edits, decoupled from deterministic base terrain.
 */
export class VoxelEditStore {
  private revision = 0;
  private resetRevision = 0;
  private readonly columnRevisions = new Map<string, number>();
  private readonly editsByChunk = new Map<string, Map<number, number>>();
  private totalEditCount = 0;

  setVoxel(wx: number, wy: number, wz: number, voxelId: number, chunkSize: number): void {
    const cx = worldToChunkCoord(wx, chunkSize);
    const cy = worldToChunkCoord(wy, chunkSize);
    const cz = worldToChunkCoord(wz, chunkSize);
    const key = chunkKey(cx, cy, cz);

    const lx = worldToLocalCoord(wx, chunkSize);
    const ly = worldToLocalCoord(wy, chunkSize);
    const lz = worldToLocalCoord(wz, chunkSize);
    const idx = localToIndex(lx, ly, lz, chunkSize);

    let chunkEdits = this.editsByChunk.get(key);
    if (!chunkEdits) {
      chunkEdits = new Map<number, number>();
      this.editsByChunk.set(key, chunkEdits);
    }
    if (!chunkEdits.has(idx)) {
      this.totalEditCount++;
    }
    if (chunkEdits.get(idx) !== voxelId) {
      this.columnRevisions.set(`${wx},${wz}`, ++this.revision);
      chunkEdits.set(idx, voxelId);
    }
  }

  getVoxel(wx: number, wy: number, wz: number, chunkSize: number): number | undefined {
    const cx = worldToChunkCoord(wx, chunkSize);
    const cy = worldToChunkCoord(wy, chunkSize);
    const cz = worldToChunkCoord(wz, chunkSize);
    const chunkEdits = this.editsByChunk.get(chunkKey(cx, cy, cz));
    if (!chunkEdits) return undefined;

    const lx = worldToLocalCoord(wx, chunkSize);
    const ly = worldToLocalCoord(wy, chunkSize);
    const lz = worldToLocalCoord(wz, chunkSize);
    return chunkEdits.get(localToIndex(lx, ly, lz, chunkSize));
  }

  hasChunkEdits(key: string): boolean {
    return this.editsByChunk.has(key);
  }

  applyToChunkData(key: string, data: Uint16Array): boolean {
    const chunkEdits = this.editsByChunk.get(key);
    if (!chunkEdits || chunkEdits.size === 0) return false;
    for (const [idx, voxelId] of chunkEdits.entries()) {
      if (idx >= 0 && idx < data.length) {
        data[idx] = voxelId;
      }
    }
    return true;
  }

  clear(): void {
    this.editsByChunk.clear();
    this.totalEditCount = 0;
    this.columnRevisions.clear();
    this.resetRevision = ++this.revision;
  }

  /** Changes only for this column, or whenever edits are cleared/restored. */
  getColumnRevision(wx: number, wz: number): number {
    return this.columnRevisions.get(`${wx},${wz}`) ?? this.resetRevision;
  }

  getEditCount(): number {
    return this.totalEditCount;
  }

  serialize(): SerializedChunkEdits[] {
    const result: SerializedChunkEdits[] = [];
    for (const [key, map] of this.editsByChunk.entries()) {
      result.push({
        key,
        entries: Array.from(map.entries()),
      });
    }
    return result;
  }

  deserialize(serialized: SerializedChunkEdits[]): void {
    this.clear();
    for (const item of serialized) {
      const map = new Map<number, number>(item.entries);
      if (map.size > 0) {
        this.editsByChunk.set(item.key, map);
        this.totalEditCount += map.size;
      }
    }
  }
}
