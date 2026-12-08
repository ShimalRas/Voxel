import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  applyGroundPhysics,
  computeFlockingVector,
  findNearestEntity,
  moveGroundEntity,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const SHEEP_PREDATORS = ['wolf'] as const;

/**
 * Meadow Sheep Behavior:
 * - Obeys gravity, fall damage, drowning, and lava burns.
 * - Flees from nearby timber wolves (with panic burst when hurt).
 * - Flocks closely with fellow sheep and grazes to recover HP/stamina.
 */
export const updateSheepBehavior: EntityBehaviorFn = (entity, dt, env) => {
  applyGroundPhysics(entity, dt, env);
  if (entity.dead) return;

  const species = ENTITY_SPECIES.sheep;
  entity.stateTimer -= dt;

  const predator = findNearestEntity(entity, env, SHEEP_PREDATORS, species.visionRange);
  if (predator || entity.hurtTimer > 0) {
    entity.state = 'flee';
    entity.targetEntityId = predator ? predator.entity.id : null;
    entity.stateTimer = 1.6;
    const awayX = predator ? entity.x - predator.entity.x : Math.sin(entity.yaw);
    const awayZ = predator ? entity.z - predator.entity.z : Math.cos(entity.yaw);
    const mult = entity.hurtTimer > 0 ? 2.0 : 1.75;
    moveGroundEntity(entity, awayX, awayZ, species.baseSpeed * mult, dt, env, {
      allowWater: false,
    });
    entity.energy = Math.max(0.05, entity.energy - 0.15 * dt);
    return;
  }

  entity.targetEntityId = null;

  const flock = computeFlockingVector(entity, env, 20);

  if (entity.stateTimer <= 0) {
    const roll = env.nextRandom();
    if (flock.neighborCount > 0 && roll < 0.48) {
      entity.state = 'flock';
      entity.stateTimer = 2.5 + env.nextRandom() * 2.0;
    } else if (roll < 0.78 || entity.hp < entity.maxHp * 0.85) {
      entity.state = 'graze';
      entity.stateTimer = 2.6 + env.nextRandom() * 2.4;
    } else {
      entity.state = 'wander';
      entity.stateTimer = 2.0 + env.nextRandom() * 2.5;
      entity.yaw += (env.nextRandom() - 0.5) * 1.6;
    }
  }

  if (entity.state === 'graze' || entity.state === 'idle') {
    entity.vx = 0;
    entity.vz = 0;
    entity.energy = Math.min(1, entity.energy + 0.12 * dt);
    if (entity.state === 'graze') {
      entity.hp = Math.min(entity.maxHp, entity.hp + 5 * dt);
    }
    entity.animPhase += dt * 2.4;
    return;
  }

  let dirX = Math.sin(entity.yaw);
  let dirZ = Math.cos(entity.yaw);

  if (entity.state === 'flock' && flock.neighborCount > 0) {
    dirX = flock.x + dirX * 0.25;
    dirZ = flock.z + dirZ * 0.25;
  }

  const moved = moveGroundEntity(entity, dirX, dirZ, species.baseSpeed, dt, env, {
    allowWater: false,
  });
  if (!moved) {
    entity.yaw += 1.4;
  }
  entity.energy = Math.max(0.1, entity.energy - 0.025 * dt);
};
