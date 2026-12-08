import type { SerializedFactionState } from '../engine/civilization/FactionManager';
import type { SerializedSettlementState } from '../engine/civilization/SettlementManager';
import type { SerializedSpawnState } from '../engine/entities/SpawnManager';
import type { SerializedSpellState } from '../engine/magic/SpellSystem';
import type { SerializedFluidState } from '../engine/simulation/FluidSimulator';
import type { SerializedSimulationClock } from '../engine/simulation/SimulationClock';
import type { SerializedChunkEdits } from '../engine/world/VoxelEditStore';
import type { WorldConfig } from './world';

export const ENGINE_VERSION = '0.3.0';
export const SAVE_FORMAT_VERSION = 2;
export const MODULAR_SAVE_FORMAT_VERSION = 3;

export interface WorldRules {
  fluidPhysics: boolean;
  autonomousConstruction: boolean;
  populationGrowth: boolean;
  magicEnabled: boolean;
  dragonsEnabled: boolean;
  dayNightCycle: boolean;
}

export function createDefaultWorldRules(): WorldRules {
  return {
    fluidPhysics: true,
    autonomousConstruction: true,
    populationGrowth: true,
    magicEnabled: true,
    dragonsEnabled: true,
    dayNightCycle: false,
  };
}

export interface WorldSimulationSnapshotV2 {
  clock: SerializedSimulationClock;
  timeOfDay: number;
  autoDayNight: boolean;
  worldRules: WorldRules;
  factions: SerializedFactionState;
  settlements: SerializedSettlementState;
  entities: SerializedSpawnState;
  fluids: SerializedFluidState;
  magic: SerializedSpellState;
}

export interface SavedWorldRecordV1 {
  id: string;
  name: string;
  seed: string;
  updatedAt: number;
  config: WorldConfig;
  edits: SerializedChunkEdits[];
}

export interface SavedWorldRecordV2 {
  formatVersion: 2;
  id: string;
  name: string;
  seed: string;
  createdAt: number;
  updatedAt: number;
  config: WorldConfig;
  edits: SerializedChunkEdits[];
  simulation: WorldSimulationSnapshotV2 | null;
  migratedFromVersion?: number;
}

export interface EnabledPluginMeta {
  id: string;
  version: string;
}

/**
 * Modular v0.3 save format separating core engine terrain/clock/material-mapping
 * from plugin-owned state records (`pluginStates`), while supporting V1 & V2 migration.
 */
export interface SavedWorldRecordV3 {
  engineVersion: string;
  formatVersion: 3;
  id: string;
  name: string;
  seed: string;
  createdAt: number;
  updatedAt: number;
  config: WorldConfig;
  generatorId: string;
  generatorVersion: string;
  materialMapping: Record<string, number>;
  edits: SerializedChunkEdits[];
  clock: SerializedSimulationClock;
  timeOfDay: number;
  autoDayNight: boolean;
  worldRules: WorldRules;
  enabledPlugins: EnabledPluginMeta[];
  pluginStates: Record<string, unknown>;
  migratedFromVersion?: number;
}

export interface SavedWorldSummary {
  id: string;
  name: string;
  seed: string;
  formatVersion: number;
  createdAt: number;
  updatedAt: number;
  dimensions: string;
  editCount: number;
  entityCount: number;
  settlementCount: number;
  factionCount: number;
  worldTicks: number;
  calendarLabel: string;
}

export interface ExportedWorldFileV2 {
  format: 'voxel-world-engine';
  version: 2;
  exportedAt: string;
  record: SavedWorldRecordV2;
}

export interface ExportedWorldFileV3 {
  format: 'voxel-world-engine';
  version: 3;
  exportedAt: string;
  record: SavedWorldRecordV3;
}
