import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  applyGroundPhysics,
  computeMeleeDamage,
  damageEntity,
  findNearestEntity,
  moveGroundEntity,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const WOLF_PREY = ['deer', 'sheep', 'explorer'] as const;

/**
 * Timber Wolf Behavior:
 * - Obeys gravity, fall damage, drowning, and lava burns.
 * - Hunts nearby deer, sheep, or cornered explorers and attacks in melee range.
 * - Gains stamina & heals upon killing prey, then rests to recover.
 */
export const updateWolfBehavior: EntityBehaviorFn = (entity, dt, env) => {
  applyGroundPhysics(entity, dt, env);
  if (entity.dead) return;

  const species = ENTITY_SPECIES.wolf;
  entity.stateTimer -= dt;

  // Flee if critically injured
  if (entity.hp < entity.maxHp * 0.24 && entity.hurtTimer > 0) {
    entity.state = 'flee';
    moveGroundEntity(
      entity,
      entity.homeX - entity.x,
      entity.homeZ - entity.z,
      species.baseSpeed * 1.4,
      dt,
      env,
      { allowWater: false },
    );
    return;
  }

  if (entity.state === 'rest') {
    entity.vx = 0;
    entity.vz = 0;
    entity.energy = Math.min(1, entity.energy + 0.18 * dt);
    entity.hp = Math.min(entity.maxHp, entity.hp + 4 * dt);
    entity.animPhase += dt * 1.2;
    if (entity.energy > 0.72 && entity.stateTimer <= 0) {
      entity.state = 'wander';
      entity.stateTimer = 3.0;
    }
    return;
  }

  if (entity.energy < 0.15) {
    entity.state = 'rest';
    entity.targetEntityId = null;
    entity.stateTimer = 4.0 + env.nextRandom() * 2.5;
    return;
  }

  // Hunt closest herbivore (prefer deer/sheep over explorers unless explorer is very close)
  const prey = findNearestEntity(entity, env, WOLF_PREY, species.visionRange);
  if (prey) {
    entity.state = 'hunt';
    entity.targetEntityId = prey.entity.id;
    const dx = prey.entity.x - entity.x;
    const dz = prey.entity.z - entity.z;
    const dist = Math.sqrt(prey.distSq);

    if (dist <= 1.38) {
      if (entity.attackCooldown <= 0) {
        const hit = computeMeleeDamage(entity, env.nextRandom);
        damageEntity(prey.entity, hit.amount, dx, dz, {
          attacker: entity,
          damageType: 'physical',
          isCrit: hit.isCrit,
          env,
        });
        entity.attackCooldown = 0.85;
        entity.animPhase += 2.5;

        if (prey.entity.dead) {
          entity.energy = Math.min(1, entity.energy + 0.45);
          entity.hp = Math.min(entity.maxHp, entity.hp + 25);
          entity.state = 'rest';
          entity.stateTimer = 3.2;
          entity.targetEntityId = null;
          entity.vx = 0;
          entity.vz = 0;
          return;
        }
      }
      return;
    }

    moveGroundEntity(entity, dx, dz, species.baseSpeed * 1.45, dt, env, {
      allowWater: false,
    });
    entity.energy = Math.max(0.05, entity.energy - 0.1 * dt);
    return;
  }

  entity.targetEntityId = null;

  if (entity.stateTimer <= 0) {
    if (env.nextRandom() < 0.25) {
      entity.state = 'rest';
      entity.stateTimer = 2.8 + env.nextRandom() * 2.0;
      return;
    }
    entity.state = 'wander';
    entity.stateTimer = 2.8 + env.nextRandom() * 3.0;

    const homeDx = entity.homeX - entity.x;
    const homeDz = entity.homeZ - entity.z;
    if (homeDx * homeDx + homeDz * homeDz > 900) {
      entity.yaw = Math.atan2(homeDx, homeDz) + (env.nextRandom() - 0.5) * 0.6;
    } else {
      entity.yaw += (env.nextRandom() - 0.5) * 1.7;
    }
  }

  const moved = moveGroundEntity(
    entity,
    Math.sin(entity.yaw),
    Math.cos(entity.yaw),
    species.baseSpeed,
    dt,
    env,
    { allowWater: false },
  );
  if (!moved) {
    entity.yaw += 1.35;
  }
  entity.energy = Math.max(0.1, entity.energy - 0.03 * dt);
};
