import { VoxelId } from '../../../types/voxel';
import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  damageEntity,
  findNearbyVoxelOfType,
  findNearestEntity,
  lerpAngle,
  sampleGroundAt,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const CANOPY_BLOCKS = [VoxelId.Leaves, VoxelId.PineLeaves, VoxelId.BlossomLeaves] as const;
const BIRD_SPOOK_KINDS = ['wolf', 'explorer'] as const;

/**
 * Sky Hawk / Songbird Behavior:
 * - Soars gracefully above terrain and oceans in sweeping thermal circles.
 * - Perches on nearby tree foliage, and flushes immediately if startled or if the tree is chopped.
 * - Takes burn damage if touching lava.
 */
export const updateBirdBehavior: EntityBehaviorFn = (entity, dt, env) => {
  if (entity.dead) return;

  const species = ENTITY_SPECIES.bird;
  entity.stateTimer -= dt;

  // Lava heat check
  const belowId = env.getVoxel(Math.floor(entity.x), Math.floor(entity.y - 0.6), Math.floor(entity.z));
  if (belowId === VoxelId.Lava) {
    damageEntity(entity, 35 * dt);
    entity.state = 'soar';
    entity.y += 4 * dt;
    if (entity.dead) return;
  }

  if (entity.state === 'perch') {
    entity.vx = 0;
    entity.vy = 0;
    entity.vz = 0;
    entity.animPhase += dt * 1.8;

    const perchBlock = env.getVoxel(Math.floor(entity.x), Math.floor(entity.y - 0.6), Math.floor(entity.z));
    const spook = findNearestEntity(entity, env, BIRD_SPOOK_KINDS, 6);
    const perchBroken = perchBlock === undefined || perchBlock === VoxelId.Air;

    if (spook || perchBroken || entity.stateTimer <= 0) {
      entity.state = 'soar';
      entity.stateTimer = 6.0 + env.nextRandom() * 7.0;
      entity.y += 1.2;
    }
    return;
  }

  if (entity.stateTimer <= 0) {
    const canopy = findNearbyVoxelOfType(env, entity.x, entity.y - 6, entity.z, CANOPY_BLOCKS, 6, 7);
    if (canopy && env.nextRandom() < 0.55) {
      entity.x = canopy.wx + 0.5;
      entity.y = canopy.wy + 1.05;
      entity.z = canopy.wz + 0.5;
      entity.state = 'perch';
      entity.stateTimer = 3.0 + env.nextRandom() * 3.5;
      return;
    }
    entity.stateTimer = 5.0 + env.nextRandom() * 5.0;
  }

  entity.state = 'soar';

  const homeDx = entity.homeX - entity.x;
  const homeDz = entity.homeZ - entity.z;
  const distSq = homeDx * homeDx + homeDz * homeDz;
  if (distSq > 2000) {
    const targetYaw = Math.atan2(homeDx, homeDz);
    entity.yaw = lerpAngle(entity.yaw, targetYaw, Math.min(1, 1.5 * dt));
  } else {
    entity.yaw += (0.28 + Math.sin(entity.animPhase * 0.12) * 0.25) * dt;
  }

  const bounds = env.getBounds();
  const nx = Math.sin(entity.yaw);
  const nz = Math.cos(entity.yaw);
  entity.x = Math.max(bounds.minX + 2, Math.min(bounds.maxX - 2, entity.x + nx * species.baseSpeed * dt));
  entity.z = Math.max(bounds.minZ + 2, Math.min(bounds.maxZ - 2, entity.z + nz * species.baseSpeed * dt));
  entity.vx = nx * species.baseSpeed;
  entity.vz = nz * species.baseSpeed;

  const ground = sampleGroundAt(env, entity.x, entity.z, entity.y);
  const desiredY = Math.min(bounds.maxY - 2, ground.y + 10.5 + Math.sin(entity.animPhase * 0.2) * 2.2);
  entity.y += (desiredY - entity.y) * Math.min(1, 2.2 * dt);
  entity.animPhase += dt * 7.5;
};
