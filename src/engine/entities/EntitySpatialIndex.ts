interface IndexedPosition {
  id: string;
  cellKey: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Grid spatial hash for fast O(1) cell-bucketed entity radius, box, and nearest-neighbor queries.
 */
export class EntitySpatialIndex {
  readonly cellSize: number;
  private readonly buckets = new Map<string, Set<string>>();
  private readonly positions = new Map<string, IndexedPosition>();

  constructor(cellSize = 8) {
    this.cellSize = Math.max(1, cellSize);
  }

  private toCellKey(x: number, z: number): string {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    return `${cx},${cz}`;
  }

  size(): number {
    return this.positions.size;
  }

  clear(): void {
    this.buckets.clear();
    this.positions.clear();
  }

  insert(id: string, x: number, y: number, z: number): void {
    this.update(id, x, y, z);
  }

  update(id: string, x: number, y: number, z: number): void {
    if (![x, y, z].every(Number.isFinite)) throw new Error('Spatial positions must be finite.');
    const nextKey = this.toCellKey(x, z);
    const prev = this.positions.get(id);

    if (prev) {
      if (prev.cellKey === nextKey) {
        prev.x = x;
        prev.y = y;
        prev.z = z;
        return;
      }
      const oldBucket = this.buckets.get(prev.cellKey);
      if (oldBucket) {
        oldBucket.delete(id);
        if (oldBucket.size === 0) this.buckets.delete(prev.cellKey);
      }
    }

    let bucket = this.buckets.get(nextKey);
    if (!bucket) {
      bucket = new Set();
      this.buckets.set(nextKey, bucket);
    }
    bucket.add(id);
    this.positions.set(id, { id, cellKey: nextKey, x, y, z });
  }

  remove(id: string): boolean {
    const prev = this.positions.get(id);
    if (!prev) return false;
    this.positions.delete(id);
    const bucket = this.buckets.get(prev.cellKey);
    if (bucket) {
      bucket.delete(id);
      if (bucket.size === 0) this.buckets.delete(prev.cellKey);
    }
    return true;
  }

  getPosition(id: string): { x: number; y: number; z: number } | undefined {
    const p = this.positions.get(id);
    return p ? { x: p.x, y: p.y, z: p.z } : undefined;
  }

  queryRadius(
    cx: number,
    cz: number,
    radius: number,
    filter?: (id: string) => boolean,
  ): string[] {
    if (![cx, cz, radius].every(Number.isFinite) || radius < 0) return [];
    const out: string[] = [];
    const rSq = radius * radius;
    const minCellX = Math.floor((cx - radius) / this.cellSize);
    const maxCellX = Math.floor((cx + radius) / this.cellSize);
    const minCellZ = Math.floor((cz - radius) / this.cellSize);
    const maxCellZ = Math.floor((cz + radius) / this.cellSize);

    for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
      for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
        const bucket = this.buckets.get(`${cellX},${cellZ}`);
        if (!bucket) continue;
        for (const id of bucket) {
          const p = this.positions.get(id);
          if (!p) continue;
          const dx = p.x - cx;
          const dz = p.z - cz;
          if (dx * dx + dz * dz <= rSq && (!filter || filter(id))) {
            out.push(id);
          }
        }
      }
    }

    return out;
  }

  queryBox(
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    filter?: (id: string) => boolean,
  ): string[] {
    const x0 = Math.min(minX, maxX);
    const x1 = Math.max(minX, maxX);
    const z0 = Math.min(minZ, maxZ);
    const z1 = Math.max(minZ, maxZ);

    const out: string[] = [];
    const minCellX = Math.floor(x0 / this.cellSize);
    const maxCellX = Math.floor(x1 / this.cellSize);
    const minCellZ = Math.floor(z0 / this.cellSize);
    const maxCellZ = Math.floor(z1 / this.cellSize);

    for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
      for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
        const bucket = this.buckets.get(`${cellX},${cellZ}`);
        if (!bucket) continue;
        for (const id of bucket) {
          const p = this.positions.get(id);
          if (!p) continue;
          if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1 && (!filter || filter(id))) {
            out.push(id);
          }
        }
      }
    }

    return out;
  }

  findNearest(
    cx: number,
    cz: number,
    maxRadius: number,
    filter?: (id: string) => boolean,
  ): { id: string; distSq: number } | null {
    const candidates = this.queryRadius(cx, cz, maxRadius, filter);
    let bestId: string | null = null;
    let bestDistSq = Infinity;

    for (const id of candidates) {
      const p = this.positions.get(id);
      if (!p) continue;
      const d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestId = id;
      }
    }

    return bestId !== null ? { id: bestId, distSq: bestDistSq } : null;
  }
}
