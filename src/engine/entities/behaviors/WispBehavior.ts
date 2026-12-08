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

const LUMINOUS_ANCHORS = [VoxelId.Lantern, VoxelId.GlowCrystal] as const;
const FRIENDLY_CREATURES = ['deer', 'sheep', 'explorer'] as const;

/**
 * Luminous Wisp Behavior:
 * - Ethereal floating spirit hovering smoothly above terrain and water.
 * - Orbits nearby Lanterns or Glow Crystals, avoids Lava heat, and gently heals nearby peaceful creatures.
 */
export const updateWispBehavior: EntityBehaviorFn = (entity, dt, env) => {
  if (entity.dead) return;

  const species = ENTITY_SPECIES.wisp;
  entity.stateTimer -= dt;
  entity.animPhase += dt * 3.8;

  // Gently restore health of nearby peaceful creatures
  const ally = findNearestEntity(entity, env, FRIENDLY_CREATURES, 4.5);
  if (ally && ally.entity.hp < ally.entity.maxHp) {
    ally.entity.hp = Math.min(ally.entity.maxHp, ally.entity.hp + 4 * dt);
  }

  const ground = sampleGroundAt(env, entity.x, entity.z, entity.y);
  if (ground.isHazard) {
    damageEntity(entity, 18 * dt);
    if (entity.dead) return;
  }

  const anchor = findNearbyVoxelOfType(env, entity.x, entity.y, entity.z, LUMINOUS_ANCHORS, 10, 5);
  const bounds = env.getBounds();

  if (anchor) {
    entity.state = 'orbit';
    const ax = anchor.wx + 0.5;
    const ay = anchor.wy + 1.6;
    const az = anchor.wz + 0.5;
    const orbitAngle = entity.animPhase * 0.45;
    const targetX = ax + Math.cos(orbitAngle) * 2.1;
    const targetZ = az + Math.sin(orbitAngle) * 2.1;
    const dx = targetX - entity.x;
    const dz = targetZ - entity.z;
    entity.x += dx * Math.min(1, 2.2 * dt);
    entity.z += dz * Math.min(1, 2.2 * dt);
    entity.y += (ay + Math.sin(entity.animPhase) * 0.45 - entity.y) * Math.min(1, 3.0 * dt);
    entity.yaw = lerpAngle(entity.yaw, Math.atan2(dx, dz), Math.min(1, 4 * dt));
    return;
  }

  entity.state = 'wander';
  if (entity.stateTimer <= 0) {
    entity.stateTimer = 2.5 + env.nextRandom() * 3.0;
    const homeDx = entity.homeX - entity.x;
    const homeDz = entity.homeZ - entity.z;
    if (homeDx * homeDx + homeDz * homeDz > 500) {
      entity.yaw = Math.atan2(homeDx, homeDz);
    } else {
      entity.yaw += (env.nextRandom() - 0.5) * 2.0;
    }
  }

  const nx = Math.sin(entity.yaw);
  const nz = Math.cos(entity.yaw);
  entity.x = Math.max(bounds.minX + 2, Math.min(bounds.maxX - 2, entity.x + nx * species.baseSpeed * dt));
  entity.z = Math.max(bounds.minZ + 2, Math.min(bounds.maxZ - 2, entity.z + nz * species.baseSpeed * dt));
  entity.vx = nx * species.baseSpeed;
  entity.vz = nz * species.baseSpeed;

  const hoverY = Math.min(bounds.maxY - 2, ground.y + 2.2 + Math.sin(entity.animPhase) * 0.65);
  entity.y += (hoverY - entity.y) * Math.min(1, 3.2 * dt);
};
