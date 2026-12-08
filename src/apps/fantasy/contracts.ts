import type { CommandResult } from '../../engine/core/CommandResult';
import type { BuildingType } from '../../types/civilization';
import type { EntityStance } from '../../types/entity';

export interface WorldPoint { x: number; y: number; z: number }

/** App-specific vocabulary; generic EngineRuntime does not import this union. */
export type FantasyCommand =
  | { type: 'move'; entityIds: readonly string[]; target: WorldPoint }
  | { type: 'attack'; entityIds: readonly string[]; targetId: string }
  | { type: 'gather'; entityIds: readonly string[]; target: WorldPoint }
  | { type: 'build'; entityIds: readonly string[]; buildingType: BuildingType; target: WorldPoint }
  | { type: 'stance'; entityIds: readonly string[]; stance: EntityStance }
  | { type: 'cancel-order' | 'clear-orders'; entityIds: readonly string[] };

export interface CommandReceipt {
  affectedIds: string[];
  ralliedDragons: number;
}

export interface FantasyCommandService {
  execute(command: FantasyCommand): CommandResult<CommandReceipt>;
  terrain(entityIds: readonly string[], target: {
    voxelId: number; voxel: WorldPoint; placement: WorldPoint;
  }): CommandResult<CommandReceipt>;
}
