import { VoxelId } from '../../../types/voxel';
import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  applyGroundPhysics,
  computeFlockingVector,
  findNearbyVoxelOfType,
  findNearestEntity,
  moveGroundEntity,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const DEER_THREATS = ['wolf', 'explorer'] as const;
const MEADOW_FOOD = [VoxelId.Wildflower, VoxelId.Grass] as const;

/**
 * Forest Stag / Deer Behavior:
 * - Obeys real gravity, fall damage, drowning, and lava hazards.
 * - Multi-ray flees away from wolves or explorers (faster if recently injured).
 * - Seeks grass/wildflowers when hungry/injured, heals while grazing, and keeps loose herd cohesion.
 */
export const updateDeerBehavior: EntityBehaviorFn = (entity, dt, env) => {
  applyGroundPhysics(entity, dt, env);
  if (entity.dead) return;

  const species = ENTITY_SPECIES.deer;
  entity.stateTimer -= dt;

  const threat = findNearestEntity(entity, env, DEER_THREATS, species.visionRange);
  if (threat || entity.hurtTimer > 0) {
    entity.state = 'flee';
    entity.targetEntityId = threat ? threat.entity.id : null;
    entity.stateTimer = 1.8;
    const awayX = threat ? entity.x - threat.entity.x : Math.sin(entity.yaw);
    const awayZ = threat ? entity.z - threat.entity.z : Math.cos(entity.yaw);
    const speedMult = entity.hurtTimer > 0 ? 2.1 : 1.85;

    moveGroundEntity(entity, awayX, awayZ, species.baseSpeed * speedMult, dt, env, {
      allowWater: false,
    });
    entity.energy = Math.max(0.05, entity.energy - 0.14 * dt);
    return;
  }

  entity.targetEntityId = null;

  if (entity.stateTimer <= 0) {
    const underfoot = env.getVoxel(Math.floor(entity.x), Math.floor(entity.y - 0.5), Math.floor(entity.z));
    const onMeadow = underfoot === VoxelId.Grass || underfoot === VoxelId.Wildflower;
    const roll = env.nextRandom();

    if (entity.energy < 0.3) {
      entity.state = 'rest';
      entity.stateTimer = 3.0 + env.nextRandom() * 2.5;
    } else if (onMeadow && (roll < 0.45 || entity.hp < entity.maxHp * 0.75)) {
      entity.state = 'graze';
      entity.stateTimer = 2.8 + env.nextRandom() * 2.2;
    } else {
      entity.state = 'wander';
      entity.stateTimer = 3.0 + env.nextRandom() * 3.5;
      entity.yaw += (env.nextRandom() - 0.5) * 1.6;
    }
  }

  if (entity.state === 'graze' || entity.state === 'rest') {
    entity.vx = 0;
    entity.vz = 0;
    entity.energy = Math.min(1, entity.energy + 0.14 * dt);
    if (entity.state === 'graze') {
      entity.hp = Math.min(entity.maxHp, entity.hp + 6 * dt);
    }
    entity.animPhase += dt * (entity.state === 'graze' ? 3.2 : 1.0);
    return;
  }

  // Seek wildflowers/meadow when mildly hurt, plus mild herd cohesion
  const herd = computeFlockingVector(entity, env, 18);
  let dirX = Math.sin(entity.yaw) + herd.x * 0.45;
  let dirZ = Math.cos(entity.yaw) + herd.z * 0.45;

  if (entity.hp < entity.maxHp * 0.8) {
    const flower = findNearbyVoxelOfType(env, entity.x, entity.y, entity.z, MEADOW_FOOD, 6, 2);
    if (flower) {
      dirX += (flower.wx + 0.5 - entity.x) * 0.25;
      dirZ += (flower.wz + 0.5 - entity.z) * 0.25;
    }
  }

  const moved = moveGroundEntity(entity, dirX, dirZ, species.baseSpeed, dt, env, {
    allowWater: false,
  });
  if (!moved) {
    entity.yaw += (env.nextRandom() > 0.5 ? 1 : -1) * 1.2;
  }
  entity.energy = Math.max(0.1, entity.energy - 0.03 * dt);
};
