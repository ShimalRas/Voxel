import { VoxelId } from '../../../types/voxel';
import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  applyGroundPhysics,
  computeMeleeDamage,
  damageEntity,
  findNearbyVoxelOfType,
  findNearestEntity,
  moveGroundEntity,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const INTERESTING_BLOCKS = [VoxelId.Lantern, VoxelId.GlowCrystal, VoxelId.Brick] as const;
const THREAT_WOLVES = ['wolf'] as const;

/**
 * Voxel Explorer Behavior:
 * - Obeys gravity, fall damage, and lava avoidance; swims buoyantly in water.
 * - Defends against attacking wolves in close range, or retreats if critically wounded.
 * - Investigates nearby Lantern, Glow Crystal, or Brick landmarks.
 */
export const updateExplorerBehavior: EntityBehaviorFn = (entity, dt, env) => {
  const underfoot = applyGroundPhysics(entity, dt, env, { swims: true });
  if (entity.dead) return;

  const species = ENTITY_SPECIES.explorer;
  entity.stateTimer -= dt;

  // Check for nearby hostile wolf
  const wolf = findNearestEntity(entity, env, THREAT_WOLVES, 8);
  if (wolf && (wolf.entity.targetEntityId === entity.id || wolf.distSq < 9 || entity.hurtTimer > 0)) {
    const dx = wolf.entity.x - entity.x;
    const dz = wolf.entity.z - entity.z;
    const dist = Math.sqrt(wolf.distSq);

    if (entity.hp < entity.maxHp * 0.3) {
      entity.state = 'flee';
      moveGroundEntity(entity, -dx, -dz, species.baseSpeed * 1.35, dt, env, {
        allowWater: true,
        swims: true,
      });
      return;
    }

    // Counter-attack if wolf gets within melee reach
    if (dist <= 1.55 && entity.attackCooldown <= 0) {
      const hit = computeMeleeDamage(entity, env.nextRandom);
      damageEntity(wolf.entity, hit.amount, dx, dz, {
        attacker: entity,
        damageType: 'physical',
        isCrit: hit.isCrit,
        env,
      });
      entity.attackCooldown = 0.95;
      entity.animPhase += 2.2;
      return;
    }
  }

  if (entity.state === 'rest') {
    entity.vx = 0;
    entity.vz = 0;
    entity.energy = Math.min(1, entity.energy + 0.15 * dt);
    entity.hp = Math.min(entity.maxHp, entity.hp + 3 * dt);
    entity.animPhase += dt * 1.2;
    if (entity.stateTimer <= 0) {
      entity.state = 'wander';
      entity.stateTimer = 4.0 + env.nextRandom() * 3.0;
    }
    return;
  }

  const landmark = findNearbyVoxelOfType(
    env,
    entity.x,
    entity.y,
    entity.z,
    INTERESTING_BLOCKS,
    11,
    4,
  );

  let dirX = Math.sin(entity.yaw);
  let dirZ = Math.cos(entity.yaw);

  if (landmark) {
    const dx = landmark.wx + 0.5 - entity.x;
    const dz = landmark.wz + 0.5 - entity.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.2) {
      dirX = dx;
      dirZ = dz;
      entity.state = underfoot.inWater ? 'swim' : 'wander';
    } else if (entity.stateTimer <= 0) {
      entity.state = 'rest';
      entity.stateTimer = 2.6;
      return;
    }
  } else if (entity.stateTimer <= 0) {
    if (entity.energy < 0.28 || env.nextRandom() < 0.18) {
      entity.state = 'rest';
      entity.stateTimer = 2.5 + env.nextRandom() * 2.0;
      return;
    }
    entity.state = underfoot.inWater ? 'swim' : 'wander';
    entity.stateTimer = 3.5 + env.nextRandom() * 4.0;
    entity.yaw += (env.nextRandom() - 0.5) * 1.4;
    dirX = Math.sin(entity.yaw);
    dirZ = Math.cos(entity.yaw);
  } else {
    entity.state = underfoot.inWater ? 'swim' : 'wander';
  }

  const speed = entity.state === 'swim' ? species.baseSpeed * 0.65 : species.baseSpeed;
  const moved = moveGroundEntity(entity, dirX, dirZ, speed, dt, env, {
    allowWater: true,
    swims: true,
  });
  if (!moved) {
    entity.yaw += (env.nextRandom() > 0.5 ? 1 : -1) * 1.35;
  }
  entity.energy = Math.max(0.1, entity.energy - 0.025 * dt);
};
