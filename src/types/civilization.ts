import type { BiomeId } from './biome';
import type { EntityKind } from './entity';
import type { SpellId } from './magic';

export type RaceId = 'human' | 'elf' | 'orc' | 'dwarf' | 'dragonoid';

export type DiplomaticStatus = 'allied' | 'neutral' | 'hostile';

export type BuildingType =
  | 'town_hall'
  | 'cottage'
  | 'watchtower'
  | 'forge'
  | 'shrine';

export interface ResourceStockpile {
  wood: number;
  stone: number;
  ore: number;
  crystal: number;
}

export interface BuildingFootprint {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface ConstructionSiteRecord {
  id: string;
  settlementId: string;
  jobId: string | null;
  buildingType: BuildingType;
  originX: number;
  originY: number;
  originZ: number;
  footprint: BuildingFootprint;
  status: 'reserved' | 'completed';
}

export interface RaceDefinition {
  id: RaceId;
  name: string;
  pluralName: string;
  entityKind: Extract<EntityKind, 'human' | 'elf' | 'orc' | 'dwarf' | 'dragonoid'>;
  bannerColor: string;
  preferredBiomes: BiomeId[];
  primarySpell: SpellId;
  supportSpell: SpellId;
  baseHp: number;
  baseDamage: number;
  moveSpeed: number;
  architectureDesc: string;
}

export interface Faction {
  id: string;
  name: string;
  race: RaceId;
  bannerColor: string;
  stockpile: ResourceStockpile;
  reserved: ResourceStockpile;
  relations: Record<string, DiplomaticStatus>;
}

export interface BlueprintBlock {
  dx: number;
  dy: number;
  dz: number;
  voxelId: number;
}

export interface ConstructionJob {
  id: string;
  buildingType: BuildingType;
  originX: number;
  originY: number;
  originZ: number;
  blocks: BlueprintBlock[];
  placedCount: number;
  completed: boolean;
  reservedCost: Partial<ResourceStockpile>;
  consumedCost: Partial<ResourceStockpile>;
  footprint: BuildingFootprint;
  siteId: string;
  assignedWorkerIds: string[];
  cancelled?: boolean;
}

export interface Settlement {
  id: string;
  factionId: string;
  race: RaceId;
  name: string;
  centerX: number;
  centerY: number;
  centerZ: number;
  radius: number;
  level: number;
  populationCap: number;
  buildQueue: ConstructionJob[];
  completedBuildings: number;
  spawnTimer: number;
}
