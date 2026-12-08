import type { EntityEnvironment } from '../entities/behaviors/BehaviorUtils';
import { sampleGroundAt } from '../entities/behaviors/BehaviorUtils';

export interface PathNode {
  x: number;
  z: number;
}

interface AStarEntry {
  x: number;
  z: number;
  y: number;
  g: number;
  f: number;
  parentKey: string | null;
}

const CARDINAL_AND_DIAG: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

/**
 * Bounded 2.5D voxel A* pathfinder for directed squads, guards, and builders.
 * Routes cleanly around walls, lava pools, water (unless allowWater), and sheer cliffs.
 */
export function findVoxelPath(
  startX: number,
  startZ: number,
  startY: number,
  goalX: number,
  goalZ: number,
  env: EntityEnvironment,
  options: { allowWater?: boolean; maxNodes?: number } = {},
): PathNode[] {
  const sx = Math.floor(startX);
  const sz = Math.floor(startZ);
  const gx = Math.floor(goalX);
  const gz = Math.floor(goalZ);

  if (sx === gx && sz === gz) {
    return [{ x: goalX, z: goalZ }];
  }

  const maxNodes = options.maxNodes ?? 240;
  const bounds = env.getBounds();

  const keyOf = (x: number, z: number): string => `${x},${z}`;
  const heuristic = (x: number, z: number): number => Math.hypot(gx - x, gz - z);

  const open = new Map<string, AStarEntry>();
  const closed = new Map<string, AStarEntry>();

  const startKey = keyOf(sx, sz);
  open.set(startKey, {
    x: sx,
    z: sz,
    y: startY,
    g: 0,
    f: heuristic(sx, sz),
    parentKey: null,
  });

  let bestNode: AStarEntry | null = null;
  let bestH = Infinity;
  let iterations = 0;

  while (open.size > 0 && iterations < maxNodes) {
    iterations++;

    // Pop lowest f-score node
    let currKey = '';
    let curr: AStarEntry | null = null;
    for (const [k, entry] of open.entries()) {
      if (!curr || entry.f < curr.f) {
        curr = entry;
        currKey = k;
      }
    }
    if (!curr) break;

    open.delete(currKey);
    closed.set(currKey, curr);

    const h = heuristic(curr.x, curr.z);
    if (h < bestH) {
      bestH = h;
      bestNode = curr;
    }

    if (curr.x === gx && curr.z === gz) {
      bestNode = curr;
      break;
    }

    for (const [dx, dz, stepCost] of CARDINAL_AND_DIAG) {
      const nx = curr.x + dx;
      const nz = curr.z + dz;
      if (nx < bounds.minX + 1 || nx > bounds.maxX - 1 || nz < bounds.minZ + 1 || nz > bounds.maxZ - 1) {
        continue;
      }

      const nKey = keyOf(nx, nz);
      if (closed.has(nKey)) continue;

      const ground = sampleGroundAt(env, nx + 0.5, nz + 0.5, curr.y);
      if (ground.isHazard) continue;
      if (!options.allowWater && ground.inWater && !(nx === gx && nz === gz)) continue;
      if (ground.y - curr.y > 1.3) continue;
      if (curr.y - ground.y > 3.8 && !ground.inWater) continue;

      const waterPenalty = ground.inWater ? 1.6 : 0;
      const gNew = curr.g + stepCost + waterPenalty;
      const existing = open.get(nKey);
      if (!existing || gNew < existing.g) {
        open.set(nKey, {
          x: nx,
          z: nz,
          y: ground.y,
          g: gNew,
          f: gNew + heuristic(nx, nz),
          parentKey: currKey,
        });
      }
    }
  }

  if (!bestNode) return [];

  const path: PathNode[] = [];
  let trace: AStarEntry | undefined = bestNode;
  while (trace) {
    path.push({ x: trace.x + 0.5, z: trace.z + 0.5 });
    trace = trace.parentKey ? closed.get(trace.parentKey) : undefined;
  }
  path.reverse();

  // Drop starting cell if path has more than 1 point
  if (path.length > 1) {
    path.shift();
  }
  return path;
}
