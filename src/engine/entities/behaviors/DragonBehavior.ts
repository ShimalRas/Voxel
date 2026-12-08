import type { WorldEntity } from '../../../types/entity';
import type { SpellId } from '../../../types/magic';
import { SPELL_DEFINITIONS } from '../../magic/SpellDefinitions';
import { ENTITY_SPECIES } from '../EntitySpecies';
import {
  computeMeleeDamage,
  damageEntity,
  lerpAngle,
  sampleGroundAt,
  type EntityBehaviorFn,
  type EntityEnvironment,
} from './BehaviorUtils';

function getDragonBreathSpell(kind: WorldEntity['kind']): SpellId {
  if (kind === 'frost_dragon') return 'frost_nova';
  if (kind === 'crystal_dragon') return 'lightning';
  return 'fireball';
}

/**
 * Dragons are strictly non-hostile toward Dragonoids, other Dragons, and any
 * Dragonoid-allied faction or settlement.
 */
export function isDragonKin(
  other: WorldEntity,
  self: WorldEntity,
  env: EntityEnvironment,
): boolean {
  if (other.kind === 'dragonoid' || other.role === 'dragon') return true;
  if (self.factionId && other.factionId && env.factionManager) {
    if (env.factionManager.areAllied(self.factionId, other.factionId)) return true;
  }
  if (other.factionId && env.factionManager) {
    const otherFaction = env.factionManager.get(other.factionId);
    if (otherFaction?.race === 'dragonoid') return true;
  }
  return false;
}

function findDragonTarget(self: WorldEntity, env: EntityEnvironment, range: number): WorldEntity | null {
  let best: WorldEntity | null = null;
  let bestD2 = range * range;
  for (const other of env.getAllEntities()) {
    if (other.dead || other.id === self.id) continue;
    if (isDragonKin(other, self, env)) continue;
    // Prefer sentient threats/intruders and large prey over tiny crabs/wisps
    if (other.kind === 'wisp' || other.kind === 'crab') continue;
    const dx = other.x - self.x;
    const dz = other.z - self.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = other;
    }
  }
  return best;
}

/**
 * Apex Dragon Behavior (Fire, Frost, Crystal Dragons):
 * - Coexists peacefully with Dragonoids & obeys their attack/move commands.
 * - Guards bonded Dragonoid settlements from intruders & hostile factions.
 * - Patrols high thermal arcs, dives onto targets, and breathes elemental spells.
 * - Retreats to mountain roost or Dragonoid citadel to regenerate when critically wounded.
 */
export const updateDragonBehavior: EntityBehaviorFn = (entity, dt, env) => {
  if (entity.dead) return;

  const species = ENTITY_SPECIES[entity.kind];
  const bounds = env.getBounds();
  entity.stateTimer -= dt;
  entity.mana = Math.min(entity.maxMana, entity.mana + 10 * dt);

  // Anchor bonded dragons near their Dragonoid settlement if it exists
  if (entity.settlementId && env.settlementManager) {
    const town = env.settlementManager.get(entity.settlementId);
    if (town) {
      entity.homeX = town.centerX + 0.5;
      entity.homeZ = town.centerZ + 0.5;
    }
  }

  // Critical retreat to roost
  if (entity.hp < entity.maxHp * 0.22) {
    entity.state = 'roost';
    entity.activityDetail = 'Resting at roost to heal';
    const dx = entity.homeX - entity.x;
    const dz = entity.homeZ - entity.z;
    const dist = Math.hypot(dx, dz);
    const ground = sampleGroundAt(env, entity.homeX, entity.homeZ, entity.y);

    if (dist > 3) {
      const yaw = Math.atan2(dx, dz);
      entity.yaw = lerpAngle(entity.yaw, yaw, Math.min(1, 3 * dt));
      entity.x += Math.sin(entity.yaw) * species.baseSpeed * dt;
      entity.z += Math.cos(entity.yaw) * species.baseSpeed * dt;
      entity.y += (ground.y + 12 - entity.y) * Math.min(1, 2 * dt);
    } else {
      entity.vx = 0;
      entity.vz = 0;
      entity.y += (ground.y + 1.5 - entity.y) * Math.min(1, 3 * dt);
      entity.hp = Math.min(entity.maxHp, entity.hp + 14 * dt);
    }
    entity.animPhase += dt * 4.5;
    return;
  }

  // Honor commander / Dragonoid move order
  if (entity.order && entity.order.type === 'move') {
    entity.activityDetail = entity.factionId ? 'Following Dragonoid escort order' : 'Flying to waypoint';
    const dx = entity.order.x - entity.x;
    const dz = entity.order.z - entity.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.8) {
      entity.order = null;
    } else {
      entity.state = 'patrol';
      entity.yaw = lerpAngle(entity.yaw, Math.atan2(dx, dz), Math.min(1, 4 * dt));
      entity.x += Math.sin(entity.yaw) * species.baseSpeed * dt;
      entity.z += Math.cos(entity.yaw) * species.baseSpeed * dt;
      const g = sampleGroundAt(env, entity.x, entity.z, entity.y);
      entity.y += (Math.min(bounds.maxY - 3, g.y + 13) - entity.y) * Math.min(1, 2.5 * dt);
      entity.animPhase += dt * 7;
      return;
    }
  }

  let manualTarget: WorldEntity | null = null;
  if (entity.order?.type === 'attack') {
    const orderTargetId = entity.order.targetId;
    const candidate = env.getAllEntities().find((e) => e.id === orderTargetId && !e.dead);
    if (candidate && !isDragonKin(candidate, entity, env)) {
      manualTarget = candidate;
    } else {
      entity.order = null;
    }
  }

  const activeTarget = manualTarget ?? findDragonTarget(entity, env, species.visionRange);

  if (activeTarget) {
    const dx = activeTarget.x - entity.x;
    const dz = activeTarget.z - entity.z;
    const horizDist = Math.hypot(dx, dz);

    entity.state = horizDist < 12 ? 'breath' : 'dive';
    entity.activityDetail = manualTarget
      ? `Executing Dragonoid strike on ${activeTarget.name}`
      : horizDist < 12
        ? `Breathing elemental fury on ${activeTarget.name}`
        : `Diving on ${activeTarget.name}`;
    entity.targetEntityId = activeTarget.id;

    const targetYaw = Math.atan2(dx, dz);
    entity.yaw = lerpAngle(entity.yaw, targetYaw, Math.min(1, 3.8 * dt));
    const nx = Math.sin(entity.yaw);
    const nz = Math.cos(entity.yaw);
    entity.x = Math.max(bounds.minX + 3, Math.min(bounds.maxX - 3, entity.x + nx * species.baseSpeed * 1.15 * dt));
    entity.z = Math.max(bounds.minZ + 3, Math.min(bounds.maxZ - 3, entity.z + nz * species.baseSpeed * 1.15 * dt));
    entity.vx = nx * species.baseSpeed;
    entity.vz = nz * species.baseSpeed;

    const desiredAltitude = horizDist < 6 ? activeTarget.y + 4.5 : activeTarget.y + 9;
    entity.y += (desiredAltitude - entity.y) * Math.min(1, 2.8 * dt);
    entity.animPhase += dt * 8.5;

    // Elemental breath spell
    const breathSpell = getDragonBreathSpell(entity.kind);
    const spellDef = SPELL_DEFINITIONS[breathSpell];
    if (
      horizDist <= 14 &&
      entity.spellCooldown <= 0 &&
      entity.mana >= spellDef.manaCost &&
      env.spellSystem &&
      env.factionManager &&
      env.spawnEntity
    ) {
      entity.mana -= spellDef.manaCost;
      entity.spellCooldown = spellDef.cooldown;
      entity.stats.spellsCast++;
      env.spellSystem.castSpell(
        breathSpell,
        entity.x,
        entity.y - 0.3,
        entity.z,
        activeTarget.x,
        activeTarget.y + 0.5,
        activeTarget.z,
        entity.id,
        entity.factionId,
        {
          getVoxel: env.getVoxel,
          setVoxelFromSimulation: env.setVoxel ?? (() => false),
          getBounds: env.getBounds,
        },
        env.getAllEntities(),
        env.spawnEntity,
        env.factionManager,
      );
    } else if (horizDist <= 2.6 && Math.abs(entity.y - activeTarget.y) <= 5 && entity.attackCooldown <= 0) {
      const hit = computeMeleeDamage(entity, env.nextRandom);
      damageEntity(activeTarget, hit.amount, dx, dz, {
        attacker: entity,
        damageType: 'physical',
        isCrit: hit.isCrit,
        env,
      });
      entity.attackCooldown = 1.2;
    }
    return;
  }

  // Thermal patrol in wide circles
  entity.targetEntityId = null;
  entity.state = 'patrol';
  entity.activityDetail = entity.factionId ? 'Guarding Dragonoid skies' : 'Patrolling thermal currents';
  const homeDx = entity.homeX - entity.x;
  const homeDz = entity.homeZ - entity.z;
  if (homeDx * homeDx + homeDz * homeDz > 2600) {
    entity.yaw = lerpAngle(entity.yaw, Math.atan2(homeDx, homeDz), Math.min(1, 1.5 * dt));
  } else {
    entity.yaw += 0.24 * dt;
  }

  const nx = Math.sin(entity.yaw);
  const nz = Math.cos(entity.yaw);
  entity.x = Math.max(bounds.minX + 3, Math.min(bounds.maxX - 3, entity.x + nx * species.baseSpeed * dt));
  entity.z = Math.max(bounds.minZ + 3, Math.min(bounds.maxZ - 3, entity.z + nz * species.baseSpeed * dt));
  entity.vx = nx * species.baseSpeed;
  entity.vz = nz * species.baseSpeed;

  const ground = sampleGroundAt(env, entity.x, entity.z, entity.y);
  const cruiseY = Math.min(bounds.maxY - 3, ground.y + 15 + Math.sin(entity.animPhase * 0.15) * 2.5);
  entity.y += (cruiseY - entity.y) * Math.min(1, 2.0 * dt);
  entity.animPhase += dt * 6.5;
};
