import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  applyGroundPhysics,
  findNearestEntity,
  moveGroundEntity,
  sampleGroundAt,
  type EntityBehaviorFn,
} from './BehaviorUtils';

const CRAB_THREATS = ['wolf', 'deer', 'explorer'] as const;

/**
 * Shore Crab Behavior:
 * - Amphibious: breathes both on sand and submerged ocean floor without drowning.
 * - Scuttles laterally along beaches & shorelines, retreating when threatened.
 */
export const updateCrabBehavior: EntityBehaviorFn = (entity, dt, env) => {
  applyGroundPhysics(entity, dt, env, { amphibious: true });
  if (entity.dead) return;

  const species = ENTITY_SPECIES.crab;
  const seaLevel = env.getSeaLevel();
  entity.stateTimer -= dt;

  const threat = findNearestEntity(entity, env, CRAB_THREATS, species.visionRange);
  if (threat) {
    entity.state = 'flee';
    entity.targetEntityId = threat.entity.id;
    const awayX = entity.x - threat.entity.x;
    const awayZ = entity.z - threat.entity.z;
    moveGroundEntity(entity, awayX, awayZ, species.baseSpeed * 1.45, dt, env, {
      allowWater: true,
      faceMovement: false,
    });
    entity.yaw = Math.atan2(awayX, awayZ) + Math.PI * 0.5;
    entity.animPhase += dt * 9;
    return;
  }

  entity.targetEntityId = null;

  if (entity.stateTimer <= 0) {
    if (env.nextRandom() < 0.3) {
      entity.state = 'idle';
      entity.stateTimer = 1.6 + env.nextRandom() * 2.0;
    } else {
      entity.state = 'scuttle';
      entity.stateTimer = 1.8 + env.nextRandom() * 2.2;
      entity.yaw += (env.nextRandom() - 0.5) * 2.4;
    }
  }

  if (entity.state === 'idle') {
    entity.vx = 0;
    entity.vz = 0;
    entity.animPhase += dt * 1.5;
    return;
  }

  let moveX = Math.cos(entity.yaw);
  let moveZ = -Math.sin(entity.yaw);

  if (entity.y > seaLevel + 4.5) {
    const shorePullX = entity.homeX - entity.x;
    const shorePullZ = entity.homeZ - entity.z;
    const pullLen = Math.hypot(shorePullX, shorePullZ) || 1;
    moveX = shorePullX / pullLen;
    moveZ = shorePullZ / pullLen;
    entity.yaw = Math.atan2(moveX, moveZ) + Math.PI * 0.5;
  }

  const probe = sampleGroundAt(env, entity.x + moveX * 0.6, entity.z + moveZ * 0.6, entity.y);
  if (probe.y > seaLevel + 5.5) {
    entity.yaw += Math.PI * 0.75;
    return;
  }

  const moved = moveGroundEntity(entity, moveX, moveZ, species.baseSpeed, dt, env, {
    allowWater: true,
    faceMovement: false,
  });
  if (!moved) {
    entity.yaw += 1.6;
  }
  entity.animPhase += dt * 7.5;
};
