import type {
  BlueprintBlock,
  BuildingFootprint,
  BuildingType,
  ConstructionJob,
  ConstructionSiteRecord,
  RaceId,
  ResourceStockpile,
  Settlement,
} from '../../types/civilization';
import type { EntityRole } from '../../types/entity';
import { VoxelId } from '../../types/voxel';
import type { WorldBounds } from '../../types/world';
import type { SpawnManager } from '../entities/SpawnManager';
import { BUILDING_COSTS, getBuildingBlueprint } from './BlueprintLibrary';
import type { FactionManager } from './FactionManager';
import { RACE_DEFINITIONS } from './RaceDefinitions';

export interface SettlementWorldInterface {
  getVoxel(wx: number, wy: number, wz: number): number | undefined;
  setVoxelFromSimulation(wx: number, wy: number, wz: number, voxelId: number): boolean;
  sampleSurfaceY(wx: number, wz: number): number;
  getSeaLevel(): number;
  getBounds?(): WorldBounds;
}

export interface SiteValidationResult {
  valid: boolean;
  reason?: string;
  footprint: BuildingFootprint;
}

export interface SerializedSettlementState {
  nextSettlementId: number;
  nextJobId: number;
  nextSiteId: number;
  settlements: Settlement[];
  sites: ConstructionSiteRecord[];
}

const BUILDING_ROTATION: BuildingType[] = ['cottage', 'watchtower', 'forge', 'cottage', 'shrine'];
const COST_KEYS: ReadonlyArray<keyof ResourceStockpile> = ['wood', 'stone', 'ore', 'crystal'];

export function computeBlueprintFootprint(
  originX: number,
  originY: number,
  originZ: number,
  blocks: ReadonlyArray<BlueprintBlock>,
): BuildingFootprint {
  const ox = Math.floor(originX);
  const oy = Math.floor(originY);
  const oz = Math.floor(originZ);
  let minX = ox;
  let maxX = ox;
  let minY = oy;
  let maxY = oy;
  let minZ = oz;
  let maxZ = oz;
  for (const b of blocks) {
    const wx = ox + b.dx;
    const wy = oy + b.dy;
    const wz = oz + b.dz;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

export function footprintsOverlap(
  a: BuildingFootprint,
  b: BuildingFootprint,
  margin = 1,
): boolean {
  return (
    a.minX - margin <= b.maxX &&
    a.maxX + margin >= b.minX &&
    a.minZ - margin <= b.maxZ &&
    a.maxZ + margin >= b.minZ
  );
}

/**
 * Manages faction settlements, ConstructionSiteRegistry, validated building transactions,
 * proportional reservation accounting, population growth, and snapshot serialization.
 */
export class SettlementManager {
  private readonly settlements = new Map<string, Settlement>();
  private readonly sites = new Map<string, ConstructionSiteRecord>();
  private nextSettlementId = 1;
  private nextJobId = 1;
  private nextSiteId = 1;

  clear(): void {
    this.settlements.clear();
    this.sites.clear();
    this.nextSettlementId = 1;
    this.nextJobId = 1;
    this.nextSiteId = 1;
  }

  get(id: string): Settlement | undefined {
    return this.settlements.get(id);
  }

  getAll(): Settlement[] {
    return Array.from(this.settlements.values());
  }

  getCount(): number {
    return this.settlements.size;
  }

  getRegisteredSites(): ConstructionSiteRecord[] {
    return Array.from(this.sites.values());
  }

  getSite(siteId: string): ConstructionSiteRecord | undefined {
    return this.sites.get(siteId);
  }

  foundSettlement(
    factionId: string,
    race: RaceId,
    centerX: number,
    centerY: number,
    centerZ: number,
    world: SettlementWorldInterface,
    spawnManager: SpawnManager,
  ): Settlement {
    const id = `settlement-${race}-${this.nextSettlementId++}`;
    const raceDef = RACE_DEFINITIONS[race];
    const settlement: Settlement = {
      id,
      factionId,
      race,
      name: `${raceDef.name} Outpost #${this.nextSettlementId - 1}`,
      centerX: Math.floor(centerX),
      centerY: Math.floor(centerY),
      centerZ: Math.floor(centerZ),
      radius: 22,
      level: 1,
      populationCap: 8,
      buildQueue: [],
      completedBuildings: 0,
      spawnTimer: 6,
    };

    this.settlements.set(id, settlement);

    // Place central town lantern marker
    world.setVoxelFromSimulation(settlement.centerX, settlement.centerY, settlement.centerZ, VoxelId.Lantern);

    // Queue starter Town Hall (funded by settlement charter so starting stockpiles remain available)
    this.queueBuilding(id, 'town_hall', settlement.centerX, settlement.centerY - 1, settlement.centerZ);

    // Spawn starting founders: 2 workers, 1 guard, 1 mage
    const roles: EntityRole[] = ['worker', 'worker', 'guard', 'mage'];
    for (let i = 0; i < roles.length; i++) {
      const angle = (i / roles.length) * Math.PI * 2;
      const sx = settlement.centerX + Math.cos(angle) * 3.5 + 0.5;
      const sz = settlement.centerZ + Math.sin(angle) * 3.5 + 0.5;
      spawnManager.spawnEntity(raceDef.entityKind, sx, settlement.centerY + 0.5, sz, undefined, {
        factionId,
        settlementId: id,
        role: roles[i],
      });
    }

    // Dragonoids coexist natively with a bonded guardian Dragon perched above their citadel
    if (race === 'dragonoid') {
      const dragonKinds = ['fire_dragon', 'frost_dragon', 'crystal_dragon'] as const;
      const guardianKind = dragonKinds[(this.nextSettlementId - 2) % dragonKinds.length];
      spawnManager.spawnEntity(
        guardianKind,
        settlement.centerX + 0.5,
        settlement.centerY + 9,
        settlement.centerZ + 0.5,
        undefined,
        {
          factionId,
          settlementId: id,
          role: 'dragon',
        },
      );
    }

    return settlement;
  }

  /**
   * Validates full blueprint footprint against world bounds, water depth, slope,
   * foundation stability, entrance accessibility, and existing reserved/completed sites.
   */
  validateConstructionSite(
    settlement: Settlement,
    buildingType: BuildingType,
    originX: number,
    originY: number,
    originZ: number,
    world: SettlementWorldInterface,
  ): SiteValidationResult {
    const ox = Math.floor(originX);
    const oy = Math.floor(originY);
    const oz = Math.floor(originZ);
    const blocks = getBuildingBlueprint(settlement.race, buildingType);
    const footprint = computeBlueprintFootprint(ox, oy, oz, blocks);
    const bounds = world.getBounds?.();

    if (bounds) {
      if (
        footprint.minX < bounds.minX + 1 ||
        footprint.maxX > bounds.maxX - 1 ||
        footprint.minZ < bounds.minZ + 1 ||
        footprint.maxZ > bounds.maxZ - 1 ||
        footprint.minY < bounds.minY + 1 ||
        footprint.maxY > bounds.maxY
      ) {
        return { valid: false, reason: 'Site exceeds world boundaries', footprint };
      }
    } else if (footprint.minY < 1) {
      return { valid: false, reason: 'Site below bedrock floor', footprint };
    }

    const seaLevel = world.getSeaLevel();
    for (const existing of this.sites.values()) {
      if (footprintsOverlap(footprint, existing.footprint, 1)) {
        return { valid: false, reason: 'Overlaps existing or reserved building site', footprint };
      }
    }

    // Check every column in horizontal footprint for water, lava, slope, and foundation support
    for (let wz = footprint.minZ; wz <= footprint.maxZ; wz++) {
      for (let wx = footprint.minX; wx <= footprint.maxX; wx++) {
        const surfY = world.sampleSurfaceY(wx, wz);
        if (surfY <= seaLevel) {
          return { valid: false, reason: 'Site is underwater or below sea level', footprint };
        }
        if (Math.abs(surfY - oy) > 2) {
          return { valid: false, reason: 'Terrain slope too steep for foundation', footprint };
        }

        const floorVoxel = world.getVoxel(wx, oy, wz);
        const aboveVoxel = world.getVoxel(wx, oy + 1, wz);
        if (
          floorVoxel === VoxelId.Water ||
          floorVoxel === VoxelId.Lava ||
          aboveVoxel === VoxelId.Water ||
          aboveVoxel === VoxelId.Lava
        ) {
          return { valid: false, reason: 'Fluid hazard on construction site', footprint };
        }
      }
    }

    // Check front entrance accessibility just south (+Z) of the blueprint footprint
    const entranceZ = footprint.maxZ + 1;
    const entranceSurface = world.sampleSurfaceY(ox, entranceZ);
    if (entranceSurface <= seaLevel || Math.abs(entranceSurface - oy) > 2) {
      return { valid: false, reason: 'Entrance blocked by water or cliff', footprint };
    }

    return { valid: true, footprint };
  }

  /**
   * Direct construction enqueue without resource cost (used for starter Town Hall & legacy callers).
   * Registers the site footprint in ConstructionSiteRegistry.
   */
  queueBuilding(
    settlementId: string,
    buildingType: BuildingType,
    originX: number,
    originY: number,
    originZ: number,
    reservedCost: Partial<ResourceStockpile> = {},
  ): ConstructionJob | null {
    const settlement = this.settlements.get(settlementId);
    if (!settlement) return null;

    const ox = Math.floor(originX);
    const oy = Math.floor(originY);
    const oz = Math.floor(originZ);
    const blocks = getBuildingBlueprint(settlement.race, buildingType);
    const footprint = computeBlueprintFootprint(ox, oy, oz, blocks);
    const jobId = `job-${this.nextJobId++}`;
    const siteId = `site-${this.nextSiteId++}`;

    const site: ConstructionSiteRecord = {
      id: siteId,
      settlementId,
      jobId,
      buildingType,
      originX: ox,
      originY: oy,
      originZ: oz,
      footprint,
      status: 'reserved',
    };
    this.sites.set(siteId, site);

    const job: ConstructionJob = {
      id: jobId,
      buildingType,
      originX: ox,
      originY: oy,
      originZ: oz,
      blocks,
      placedCount: 0,
      completed: false,
      reservedCost: { ...reservedCost },
      consumedCost: {},
      footprint,
      siteId,
      assignedWorkerIds: [],
    };
    settlement.buildQueue.push(job);
    return job;
  }

  /**
   * Transactional construction queuing:
   * 1. Validate entire footprint, terrain, bounds, and overlap BEFORE touching resources.
   * 2. Reserve required resources atomically (never consumed before completion/placement).
   * 3. Register reserved site and create ConstructionJob.
   */
  queueValidatedBuilding(
    settlementId: string,
    buildingType: BuildingType,
    originX: number,
    originY: number,
    originZ: number,
    world: SettlementWorldInterface,
    factionManager: FactionManager,
  ): { job: ConstructionJob | null; reason?: string } {
    const settlement = this.settlements.get(settlementId);
    if (!settlement) {
      return { job: null, reason: 'Settlement not found' };
    }

    const validation = this.validateConstructionSite(
      settlement,
      buildingType,
      originX,
      originY,
      originZ,
      world,
    );
    if (!validation.valid) {
      return { job: null, reason: validation.reason };
    }

    const cost = BUILDING_COSTS[buildingType];
    if (!factionManager.reserveResources(settlement.factionId, cost)) {
      return { job: null, reason: 'Insufficient available resources' };
    }

    const job = this.queueBuilding(
      settlementId,
      buildingType,
      originX,
      originY,
      originZ,
      cost,
    );
    if (!job) {
      factionManager.releaseReservedResources(settlement.factionId, cost);
      return { job: null, reason: 'Failed to enqueue job' };
    }
    return { job };
  }

  /**
   * Finds an open validated build site around the settlement perimeter, then reserves
   * resources only after the site passes all validation checks.
   */
  tryAutoQueueBuilding(
    settlement: Settlement,
    world: SettlementWorldInterface,
    factionManager: FactionManager,
  ): ConstructionJob | null {
    if (settlement.buildQueue.some((j) => !j.completed)) return null;

    const nextType =
      BUILDING_ROTATION[settlement.completedBuildings % BUILDING_ROTATION.length];
    const cost = BUILDING_COSTS[nextType];
    if (!factionManager.hasAvailableResources(settlement.factionId, cost)) {
      return null;
    }

    const baseIdx = settlement.completedBuildings + 1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const idx = baseIdx + attempt;
      const angle = idx * 2.39996; // Golden angle distribution around town center
      const dist = 7 + (attempt % 4) * 3.5;
      const ox = Math.round(settlement.centerX + Math.cos(angle) * dist);
      const oz = Math.round(settlement.centerZ + Math.sin(angle) * dist);
      const surfaceY = world.sampleSurfaceY(ox, oz);
      if (surfaceY <= world.getSeaLevel()) continue;

      const res = this.queueValidatedBuilding(
        settlement.id,
        nextType,
        ox,
        surfaceY,
        oz,
        world,
        factionManager,
      );
      if (res.job) {
        return res.job;
      }
    }

    return null;
  }

  /**
   * Consumes reserved resources proportionally as blueprint blocks are placed into the world.
   */
  recordJobProgress(
    settlementId: string,
    jobId: string,
    factionManager: FactionManager,
  ): void {
    const settlement = this.settlements.get(settlementId);
    if (!settlement) return;
    const job = settlement.buildQueue.find((j) => j.id === jobId);
    if (!job) return;

    const totalBlocks = Math.max(1, job.blocks.length);
    const ratio = Math.min(1, job.placedCount / totalBlocks);
    const deltaToConsume: Partial<ResourceStockpile> = {};
    let hasDelta = false;

    for (const k of COST_KEYS) {
      const reservedTotal = job.reservedCost[k] ?? 0;
      if (reservedTotal <= 0) continue;
      const targetConsumed =
        job.placedCount >= totalBlocks ? reservedTotal : Math.floor(reservedTotal * ratio);
      const alreadyConsumed = job.consumedCost[k] ?? 0;
      const delta = Math.max(0, targetConsumed - alreadyConsumed);
      if (delta > 0) {
        deltaToConsume[k] = delta;
        job.consumedCost[k] = alreadyConsumed + delta;
        hasDelta = true;
      }
    }

    if (hasDelta) {
      factionManager.consumeReservedResources(settlement.factionId, deltaToConsume);
    }
  }

  /**
   * Cancels an active construction job, refunds all unconsumed reserved resources back to
   * available stockpile, releases the site reservation, and clears worker orders targeting it.
   */
  cancelBuildingJob(
    settlementId: string,
    jobId: string,
    factionManager: FactionManager,
    spawnManager?: SpawnManager,
  ): boolean {
    const settlement = this.settlements.get(settlementId);
    if (!settlement) return false;

    const idx = settlement.buildQueue.findIndex((j) => j.id === jobId);
    if (idx === -1) return false;

    const job = settlement.buildQueue[idx];
    const unconsumed: Partial<ResourceStockpile> = {};
    for (const k of COST_KEYS) {
      const rem = Math.max(0, (job.reservedCost[k] ?? 0) - (job.consumedCost[k] ?? 0));
      if (rem > 0) unconsumed[k] = rem;
    }
    factionManager.releaseReservedResources(settlement.factionId, unconsumed);

    job.cancelled = true;
    settlement.buildQueue.splice(idx, 1);
    if (job.siteId) {
      this.sites.delete(job.siteId);
    }

    if (spawnManager) {
      for (const ent of spawnManager.registry.getAll()) {
        if (ent.order?.type === 'build' && ent.order.jobId === jobId) {
          ent.order = null;
        }
      }
    }

    return true;
  }

  /**
   * Removes a settlement, refunding all pending construction reservations and freeing sites.
   */
  removeSettlement(
    settlementId: string,
    factionManager: FactionManager,
    spawnManager?: SpawnManager,
  ): boolean {
    const settlement = this.settlements.get(settlementId);
    if (!settlement) return false;

    for (const job of [...settlement.buildQueue]) {
      this.cancelBuildingJob(settlementId, job.id, factionManager, spawnManager);
    }

    for (const [siteId, site] of this.sites.entries()) {
      if (site.settlementId === settlementId) {
        this.sites.delete(siteId);
      }
    }

    if (spawnManager) {
      for (const ent of spawnManager.registry.getAll()) {
        if (ent.settlementId === settlementId) {
          ent.settlementId = null;
          if (ent.order?.type === 'build' && ent.order.settlementId === settlementId) {
            ent.order = null;
          }
        }
      }
    }

    this.settlements.delete(settlementId);
    return true;
  }

  step(
    dt: number,
    world: SettlementWorldInterface,
    factionManager: FactionManager,
    spawnManager: SpawnManager,
  ): void {
    const allEntities = spawnManager.registry.getAll();

    for (const settlement of this.settlements.values()) {
      // Finalize finished jobs, finalize resource consumption, and update site status
      for (const job of settlement.buildQueue) {
        if (!job.completed && job.placedCount >= job.blocks.length) {
          this.recordJobProgress(settlement.id, job.id, factionManager);
          job.completed = true;
          settlement.completedBuildings++;
          settlement.populationCap = Math.min(18, 6 + settlement.completedBuildings * 2);
          settlement.level = 1 + Math.floor(settlement.completedBuildings / 2);
          settlement.radius = Math.min(36, 20 + settlement.completedBuildings * 2);

          const site = this.sites.get(job.siteId);
          if (site) {
            site.status = 'completed';
            site.jobId = null;
          }
        }
      }
      settlement.buildQueue = settlement.buildQueue.filter((j) => !j.completed && !j.cancelled);

      // Auto-queue validated buildings when faction has available resources
      this.tryAutoQueueBuilding(settlement, world, factionManager);

      // Periodically train citizens if under population cap
      settlement.spawnTimer -= dt;
      if (settlement.spawnTimer <= 0) {
        settlement.spawnTimer = 10;
        const citizens = allEntities.filter((e) => !e.dead && e.settlementId === settlement.id);
        if (citizens.length < settlement.populationCap) {
          const workerCount = citizens.filter((c) => c.role === 'worker').length;
          const mageCount = citizens.filter((c) => c.role === 'mage').length;
          const nextRole: EntityRole =
            workerCount < 2 ? 'worker' : mageCount < 1 ? 'mage' : 'guard';

          const raceDef = RACE_DEFINITIONS[settlement.race];
          spawnManager.spawnEntity(
            raceDef.entityKind,
            settlement.centerX + 1.5,
            settlement.centerY + 1,
            settlement.centerZ + 1.5,
            undefined,
            {
              factionId: settlement.factionId,
              settlementId: settlement.id,
              role: nextRole,
            },
          );
        }
      }
    }
  }

  serialize(): SerializedSettlementState {
    return {
      nextSettlementId: this.nextSettlementId,
      nextJobId: this.nextJobId,
      nextSiteId: this.nextSiteId,
      settlements: this.getAll().map((s) => ({
        ...s,
        buildQueue: s.buildQueue.map((j) => ({
          ...j,
          blocks: j.blocks.map((b) => ({ ...b })),
          reservedCost: { ...j.reservedCost },
          consumedCost: { ...j.consumedCost },
          footprint: { ...j.footprint },
          assignedWorkerIds: [...j.assignedWorkerIds],
        })),
      })),
      sites: this.getRegisteredSites().map((site) => ({
        ...site,
        footprint: { ...site.footprint },
      })),
    };
  }

  deserialize(snapshot: SerializedSettlementState): void {
    this.clear();
    this.nextSettlementId = Math.max(1, Math.floor(snapshot.nextSettlementId || 1));
    this.nextJobId = Math.max(1, Math.floor(snapshot.nextJobId || 1));
    this.nextSiteId = Math.max(1, Math.floor(snapshot.nextSiteId || 1));

    for (const site of snapshot.sites ?? []) {
      this.sites.set(site.id, {
        ...site,
        footprint: { ...site.footprint },
      });
    }

    for (const s of snapshot.settlements ?? []) {
      this.settlements.set(s.id, {
        ...s,
        buildQueue: (s.buildQueue ?? []).map((j) => ({
          ...j,
          blocks: (j.blocks ?? []).map((b) => ({ ...b })),
          reservedCost: { ...(j.reservedCost ?? {}) },
          consumedCost: { ...(j.consumedCost ?? {}) },
          footprint: j.footprint
            ? { ...j.footprint }
            : computeBlueprintFootprint(j.originX, j.originY, j.originZ, j.blocks ?? []),
          siteId: j.siteId ?? '',
          assignedWorkerIds: [...(j.assignedWorkerIds ?? [])],
        })),
      });
    }
  }
}
