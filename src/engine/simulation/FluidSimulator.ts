import { VoxelId } from '../../types/voxel';
import type { WorldBounds } from '../../types/world';
import { defaultVoxelRegistry } from '../voxels/VoxelRegistry';

export interface FluidWorldAccessor {
  getVoxel(wx: number, wy: number, wz: number): number | undefined;
  setVoxelFromSimulation(wx: number, wy: number, wz: number, voxelId: number): boolean;
  getBounds(): WorldBounds;
}

const MAX_WATER_SPREAD = 7;
const MAX_LAVA_SPREAD = 4;
const WATER_TICK_INTERVAL = 2; // 10 Hz at 20 Hz SimulationClock
const LAVA_TICK_INTERVAL = 6;  // ~3.3 Hz (viscous)
const FALLING_TICK_INTERVAL = 2;
const MAX_UPDATES_PER_STEP = 256;

const FALLING_BIT = 16; // bit 4 marks downward waterfall/lavafall column
const LEVEL_MASK = 15;  // bits 0..3 hold spread distance (0 = source)

const HORIZ_OFFSETS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const ALL_OFFSETS: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function coordKey(wx: number, wy: number, wz: number): string {
  return `${wx},${wy},${wz}`;
}

function parseCoordKey(key: string): [number, number, number] {
  const parts = key.split(',');
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

function isDisplaceableByFluid(voxelId: number): boolean {
  return voxelId === VoxelId.Air || voxelId === VoxelId.Wildflower;
}

function isGranularBlock(voxelId: number): boolean {
  return voxelId === VoxelId.Sand || voxelId === VoxelId.Gravel;
}

export interface SerializedFluidState {
  fluidMeta: Array<[string, number]>;
  waterQueue: string[];
  lavaQueue: string[];
  fallingQueue: string[];
}

/**
 * Simulates cellular automata fluid flow (Water & Lava), source-removal draining,
 * Water+Lava mineral reactions (Cobblestone / DarkStone), and falling granular blocks (Sand / Gravel).
 */
export class FluidSimulator {
  /** Tracks flowing fluid metadata: absent or 0 = source block; >0 = flowing depth/falling bit. */
  private readonly fluidMeta = new Map<string, number>();

  private waterQueue = new Set<string>();
  private lavaQueue = new Set<string>();
  private fallingQueue = new Set<string>();

  clear(): void {
    this.fluidMeta.clear();
    this.waterQueue.clear();
    this.lavaQueue.clear();
    this.fallingQueue.clear();
  }

  getActiveCount(): number {
    return this.waterQueue.size + this.lavaQueue.size + this.fallingQueue.size;
  }

  getFlowingCellCount(): number {
    return this.fluidMeta.size;
  }

  /**
   * Notifies the physics engine when any voxel changes (user edit, undo/redo, or simulation step).
   */
  notifyBlockChanged(
    wx: number,
    wy: number,
    wz: number,
    prevId: number,
    nextId: number,
    world: FluidWorldAccessor,
  ): void {
    const key = coordKey(wx, wy, wz);

    // If a fluid block was removed or replaced by a different block, clear its flowing metadata
    if ((prevId === VoxelId.Water || prevId === VoxelId.Lava) && nextId !== prevId) {
      this.fluidMeta.delete(key);
    }

    // Newly placed liquid becomes a persistent source (meta = 0) unless already set as flowing
    if ((nextId === VoxelId.Water || nextId === VoxelId.Lava) && !this.fluidMeta.has(key)) {
      this.fluidMeta.set(key, 0);
    }

    // Wake up local neighborhood for fluids & granular blocks
    for (const [ox, oy, oz] of ALL_OFFSETS) {
      const nx = wx + ox;
      const ny = wy + oy;
      const nz = wz + oz;
      const id = world.getVoxel(nx, ny, nz);
      if (id === undefined) continue;

      const nKey = coordKey(nx, ny, nz);
      if (id === VoxelId.Water) {
        this.waterQueue.add(nKey);
      } else if (id === VoxelId.Lava) {
        this.lavaQueue.add(nKey);
      } else if (isGranularBlock(id)) {
        this.fallingQueue.add(nKey);
      }
    }
  }

  step(tick: number, world: FluidWorldAccessor): void {
    if (tick % FALLING_TICK_INTERVAL === 0 && this.fallingQueue.size > 0) {
      this.stepFallingBlocks(world);
    }
    if (tick % WATER_TICK_INTERVAL === 0 && this.waterQueue.size > 0) {
      this.stepLiquid(VoxelId.Water, MAX_WATER_SPREAD, world);
    }
    if (tick % LAVA_TICK_INTERVAL === 0 && this.lavaQueue.size > 0) {
      this.stepLiquid(VoxelId.Lava, MAX_LAVA_SPREAD, world);
    }
  }

  private stepFallingBlocks(world: FluidWorldAccessor): void {
    const currentBatch = Array.from(this.fallingQueue);
    this.fallingQueue.clear();
    const bounds = world.getBounds();

    // Process bottom-up so vertical sand columns fall smoothly without gaps
    const parsed = currentBatch.map(parseCoordKey);
    parsed.sort((a, b) => a[1] - b[1]);

    let processed = 0;
    for (const [wx, wy, wz] of parsed) {
      if (processed >= MAX_UPDATES_PER_STEP) {
        this.fallingQueue.add(coordKey(wx, wy, wz));
        continue;
      }

      if (wy <= bounds.minY + 1) continue;
      const id = world.getVoxel(wx, wy, wz);
      if (id === undefined || !isGranularBlock(id)) continue;

      const below = world.getVoxel(wx, wy - 1, wz);
      if (below === undefined) continue;

      if (below === VoxelId.Air || below === VoxelId.Wildflower || below === VoxelId.Water || below === VoxelId.Lava) {
        // Move block one voxel downward
        const movedDown = world.setVoxelFromSimulation(wx, wy - 1, wz, id);
        if (movedDown) {
          world.setVoxelFromSimulation(wx, wy, wz, VoxelId.Air);
          this.fallingQueue.add(coordKey(wx, wy - 1, wz));
          // Wake any sand/gravel directly above and adjacent fluids
          this.wakeNeighborsAfterChange(wx, wy, wz, world);
          this.wakeNeighborsAfterChange(wx, wy - 1, wz, world);
          processed++;
        }
      }
    }
  }

  private stepLiquid(
    liquidId: number,
    maxSpread: number,
    world: FluidWorldAccessor,
  ): void {
    const queue = liquidId === VoxelId.Water ? this.waterQueue : this.lavaQueue;
    const batch = Array.from(queue);
    queue.clear();
    const bounds = world.getBounds();
    const justDrained = new Set<string>();
    const survivors: string[] = [];

    let processed = 0;

    // Pass A: Drain unsupported flowing cells first so dying waves never spread back into drained neighbors
    for (const key of batch) {
      if (processed >= MAX_UPDATES_PER_STEP) {
        queue.add(key);
        continue;
      }

      const [wx, wy, wz] = parseCoordKey(key);
      if (wy < bounds.minY + 1 || wy > bounds.maxY) continue;

      const currentId = world.getVoxel(wx, wy, wz);
      if (currentId !== liquidId) {
        this.fluidMeta.delete(key);
        continue;
      }

      const meta = this.fluidMeta.get(key) ?? 0;
      const isSource = meta === 0;
      const isFalling = (meta & FALLING_BIT) !== 0;
      const effLevel = meta & LEVEL_MASK;

      if (!isSource && !this.hasUpstreamFeeder(wx, wy, wz, liquidId, isFalling, effLevel, world)) {
        this.fluidMeta.delete(key);
        world.setVoxelFromSimulation(wx, wy, wz, VoxelId.Air);
        justDrained.add(key);
        this.wakeFluidNeighbors(wx, wy, wz, world);
        processed++;
        continue;
      }

      survivors.push(key);
    }

    // Pass B: Flow downward & spread horizontally for cells that still have valid upstream support
    for (const key of survivors) {
      if (processed >= MAX_UPDATES_PER_STEP) {
        queue.add(key);
        continue;
      }

      const [wx, wy, wz] = parseCoordKey(key);
      if (world.getVoxel(wx, wy, wz) !== liquidId) continue;

      const meta = this.fluidMeta.get(key) ?? 0;
      const isSource = meta === 0;
      const isFalling = (meta & FALLING_BIT) !== 0;
      const effLevel = meta & LEVEL_MASK;

      // Re-verify support in case a neighbor in the same batch drained later in Pass A
      if (!isSource && !this.hasUpstreamFeeder(wx, wy, wz, liquidId, isFalling, effLevel, world)) {
        this.fluidMeta.delete(key);
        world.setVoxelFromSimulation(wx, wy, wz, VoxelId.Air);
        justDrained.add(key);
        this.wakeFluidNeighbors(wx, wy, wz, world);
        processed++;
        continue;
      }

      // 1. Try flowing straight down first
      if (wy - 1 >= bounds.minY + 1) {
        const below = world.getVoxel(wx, wy - 1, wz);
        if (below !== undefined) {
          const belowKey = coordKey(wx, wy - 1, wz);
          if (isDisplaceableByFluid(below) && !justDrained.has(belowKey)) {
            this.fluidMeta.set(belowKey, FALLING_BIT);
            if (world.setVoxelFromSimulation(wx, wy - 1, wz, liquidId)) {
              queue.add(belowKey);
              this.wakeNeighborsAfterChange(wx, wy - 1, wz, world);
              processed++;
            }
            if (!isSource) continue;
          } else if (this.tryLiquidReaction(wx, wy - 1, wz, liquidId, below, world)) {
            processed++;
            continue;
          }
        }
      }

      // 2. Spread horizontally if resting on a solid/liquid floor
      const belowId = world.getVoxel(wx, wy - 1, wz);
      const canSpreadHoriz =
        belowId !== undefined &&
        !isDisplaceableByFluid(belowId) &&
        effLevel < maxSpread;

      if (canSpreadHoriz) {
        const nextLevel = effLevel + 1;
        for (const [ox, oz] of HORIZ_OFFSETS) {
          const nx = wx + ox;
          const nz = wz + oz;
          if (nx < bounds.minX || nx > bounds.maxX || nz < bounds.minZ || nz > bounds.maxZ) {
            continue;
          }
          const nId = world.getVoxel(nx, wy, nz);
          if (nId === undefined) continue;

          const nKey = coordKey(nx, wy, nz);
          if (isDisplaceableByFluid(nId) && !justDrained.has(nKey)) {
            this.fluidMeta.set(nKey, nextLevel);
            if (world.setVoxelFromSimulation(nx, wy, nz, liquidId)) {
              queue.add(nKey);
              this.wakeNeighborsAfterChange(nx, wy, nz, world);
              processed++;
            }
          } else if (nId === liquidId) {
            const nMeta = this.fluidMeta.get(nKey) ?? 0;
            if (nMeta > 0 && (nMeta & FALLING_BIT) === 0 && (nMeta & LEVEL_MASK) > nextLevel) {
              this.fluidMeta.set(nKey, nextLevel);
              queue.add(nKey);
            }
          } else {
            this.tryLiquidReaction(nx, wy, nz, liquidId, nId, world);
          }
        }
      }
    }
  }

  private hasUpstreamFeeder(
    wx: number,
    wy: number,
    wz: number,
    liquidId: number,
    isFalling: boolean,
    effLevel: number,
    world: FluidWorldAccessor,
  ): boolean {
    const above = world.getVoxel(wx, wy + 1, wz);
    if (above === liquidId) return true;
    if (isFalling) return false; // Falling column depends strictly on liquid directly above

    for (const [ox, oz] of HORIZ_OFFSETS) {
      const nx = wx + ox;
      const nz = wz + oz;
      const nId = world.getVoxel(nx, wy, nz);
      if (nId !== liquidId) continue;

      const nMeta = this.fluidMeta.get(coordKey(nx, wy, nz)) ?? 0;
      const nIsFalling = (nMeta & FALLING_BIT) !== 0;
      const nLevel = nMeta & LEVEL_MASK;
      if (nMeta === 0 || nIsFalling || nLevel < effLevel) {
        return true;
      }
    }

    return false;
  }

  private tryLiquidReaction(
    tx: number,
    ty: number,
    tz: number,
    incomingLiquid: number,
    targetId: number,
    world: FluidWorldAccessor,
  ): boolean {
    if (incomingLiquid === VoxelId.Water && targetId === VoxelId.Lava) {
      const tKey = coordKey(tx, ty, tz);
      const tMeta = this.fluidMeta.get(tKey) ?? 0;
      const resultBlock = tMeta === 0 ? VoxelId.DarkStone : VoxelId.Cobblestone;
      this.fluidMeta.delete(tKey);
      world.setVoxelFromSimulation(tx, ty, tz, resultBlock);
      this.wakeNeighborsAfterChange(tx, ty, tz, world);
      return true;
    }

    if (incomingLiquid === VoxelId.Lava && targetId === VoxelId.Water) {
      const tKey = coordKey(tx, ty, tz);
      this.fluidMeta.delete(tKey);
      world.setVoxelFromSimulation(tx, ty, tz, VoxelId.Cobblestone);
      this.wakeNeighborsAfterChange(tx, ty, tz, world);
      return true;
    }

    return false;
  }

  private wakeFluidNeighbors(wx: number, wy: number, wz: number, world: FluidWorldAccessor): void {
    for (const [ox, oy, oz] of ALL_OFFSETS) {
      if (ox === 0 && oy === 0 && oz === 0) continue;
      const nx = wx + ox;
      const ny = wy + oy;
      const nz = wz + oz;
      const id = world.getVoxel(nx, ny, nz);
      if (id === VoxelId.Water) {
        this.waterQueue.add(coordKey(nx, ny, nz));
      } else if (id === VoxelId.Lava) {
        this.lavaQueue.add(coordKey(nx, ny, nz));
      } else if (id !== undefined && isGranularBlock(id)) {
        this.fallingQueue.add(coordKey(nx, ny, nz));
      }
    }
  }

  private wakeNeighborsAfterChange(wx: number, wy: number, wz: number, world: FluidWorldAccessor): void {
    const above = world.getVoxel(wx, wy + 1, wz);
    if (above !== undefined && isGranularBlock(above)) {
      this.fallingQueue.add(coordKey(wx, wy + 1, wz));
    }
    for (const [ox, oz] of HORIZ_OFFSETS) {
      const id = world.getVoxel(wx + ox, wy, wz + oz);
      if (id === VoxelId.Water) this.waterQueue.add(coordKey(wx + ox, wy, wz + oz));
      else if (id === VoxelId.Lava) this.lavaQueue.add(coordKey(wx + ox, wy, wz + oz));
    }
    // Note: solidifying water/lava checks above
    if (above === VoxelId.Water) this.waterQueue.add(coordKey(wx, wy + 1, wz));
    else if (above === VoxelId.Lava) this.lavaQueue.add(coordKey(wx, wy + 1, wz));
  }

  serialize(): SerializedFluidState {
    return {
      fluidMeta: Array.from(this.fluidMeta.entries()),
      waterQueue: Array.from(this.waterQueue),
      lavaQueue: Array.from(this.lavaQueue),
      fallingQueue: Array.from(this.fallingQueue),
    };
  }

  deserialize(snapshot: SerializedFluidState): void {
    this.clear();
    for (const [k, v] of snapshot.fluidMeta ?? []) {
      this.fluidMeta.set(k, v);
    }
    for (const k of snapshot.waterQueue ?? []) {
      this.waterQueue.add(k);
    }
    for (const k of snapshot.lavaQueue ?? []) {
      this.lavaQueue.add(k);
    }
    for (const k of snapshot.fallingQueue ?? []) {
      this.fallingQueue.add(k);
    }
  }
}

export function isVoxelBlockingLiquid(id: number): boolean {
  return defaultVoxelRegistry.isCollidable(id);
}
