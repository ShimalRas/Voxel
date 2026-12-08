import type { RaceId } from '../../../types/civilization';
import type { WorldEntity } from '../../../types/entity';
import { VoxelId } from '../../../types/voxel';
import { findVoxelPath } from '../../civilization/Pathfinder';
import { RACE_DEFINITIONS } from '../../civilization/RaceDefinitions';
import { SPELL_DEFINITIONS } from '../../magic/SpellDefinitions';
import { ENTITY_SPECIES } from '../EntitySpecies';
import { grantEntityXp } from '../EntityStats';
import {
  applyGroundPhysics,
  computeMeleeDamage,
  damageEntity,
  findNearbyVoxelOfType,
  moveGroundEntity,
  type EntityBehaviorFn,
  type EntityEnvironment,
} from './BehaviorUtils';

const HARVEST_WOOD_BLOCKS = [VoxelId.Wood, VoxelId.PineWood, VoxelId.BirchWood] as const;
const HARVEST_MINERAL_BLOCKS = [
  VoxelId.CoalOre,
  VoxelId.IronOre,
  VoxelId.GlowCrystal,
  VoxelId.Stone,
  VoxelId.Granite,
] as const;

export function isEnemyOfCitizen(
  self: WorldEntity,
  other: WorldEntity,
  env: EntityEnvironment,
): boolean {
  if (other.dead || other.id === self.id) return false;
  if (other.kind === 'wolf') return true;

  // Dragonoids and Dragons are non-hostile kindred spirits
  if (self.kind === 'dragonoid' && other.role === 'dragon') return false;
  if (other.role === 'dragon') {
    if (self.factionId && other.factionId && env.factionManager?.areAllied(self.factionId, other.factionId)) {
      return false;
    }
    const selfFaction = self.factionId ? env.factionManager?.get(self.factionId) : undefined;
    if (selfFaction?.race === 'dragonoid') return false;
    return true;
  }

  if (self.factionId && other.factionId && env.factionManager) {
    return env.factionManager.areHostile(self.factionId, other.factionId);
  }

  // Unaligned orcs skirmish with other sentient races
  if (!self.factionId && self.kind === 'orc' && other.role !== 'wildlife' && other.kind !== 'orc') {
    return true;
  }
  return false;
}

function findClosestHostile(
  self: WorldEntity,
  env: EntityEnvironment,
  range: number,
): WorldEntity | null {
  let best: WorldEntity | null = null;
  let bestD2 = range * range;
  for (const other of env.getAllEntities()) {
    if (!isEnemyOfCitizen(self, other, env)) continue;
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

function findInjuredAlly(
  self: WorldEntity,
  env: EntityEnvironment,
  range: number,
): WorldEntity | null {
  let best: WorldEntity | null = null;
  let bestRatio = 0.78;
  const rSq = range * range;
  for (const other of env.getAllEntities()) {
    if (other.dead) continue;
    const allied =
      self.factionId && other.factionId
        ? env.factionManager?.areAllied(self.factionId, other.factionId)
        : other.kind === self.kind;
    if (!allied) continue;
    const d2 = (other.x - self.x) ** 2 + (other.z - self.z) ** 2;
    if (d2 > rSq) continue;
    const ratio = other.hp / Math.max(1, other.maxHp);
    if (ratio < bestRatio) {
      bestRatio = ratio;
      best = other;
    }
  }
  return best;
}

function findDistressedAlly(
  self: WorldEntity,
  env: EntityEnvironment,
  range: number,
): WorldEntity | null {
  const rSq = range * range;
  for (const other of env.getAllEntities()) {
    if (other.dead || other.id === self.id || other.hurtTimer <= 0) continue;
    const allied =
      self.factionId && other.factionId
        ? env.factionManager?.areAllied(self.factionId, other.factionId)
        : other.kind === self.kind;
    if (!allied) continue;
    const d2 = (other.x - self.x) ** 2 + (other.z - self.z) ** 2;
    if (d2 <= rSq) return other;
  }
  return null;
}

/**
 * Dragonoids can rally and command nearby unbound or allied Dragons to attack
 * their target or escort a march order.
 */
export function commandNearbyDragons(
  commander: WorldEntity,
  order: { type: 'attack'; targetId: string } | { type: 'move'; x: number; y: number; z: number },
  env: EntityEnvironment,
  radius = 36,
): number {
  if (commander.kind !== 'dragonoid') return 0;
  const rSq = radius * radius;
  let rallied = 0;

  for (const other of env.getAllEntities()) {
    if (other.dead || other.role !== 'dragon') continue;
    const compatible =
      !other.factionId ||
      other.factionId === commander.factionId ||
      Boolean(
        commander.factionId &&
          other.factionId &&
          env.factionManager?.areAllied(commander.factionId, other.factionId),
      );
    if (!compatible) continue;

    const d2 = (other.x - commander.x) ** 2 + (other.z - commander.z) ** 2;
    if (d2 > rSq) continue;

    // Bind wild dragons to the Dragonoid commander's faction & settlement
    if (!other.factionId && commander.factionId) {
      other.factionId = commander.factionId;
      other.settlementId = commander.settlementId;
    }

    other.order = { ...order };
    other.activityDetail =
      order.type === 'attack'
        ? `Obeying ${commander.name}'s strike order`
        : `Escorting ${commander.name}`;
    rallied++;
  }

  if (rallied > 0 && env.spellSystem) {
    env.spellSystem.addBurst(commander.x, commander.y + 1.2, commander.z, 3.2, '#c026d3', 0.45);
  }
  return rallied;
}

function moveTowardWithPath(
  entity: WorldEntity,
  goalX: number,
  goalZ: number,
  speed: number,
  dt: number,
  env: EntityEnvironment,
): void {
  const dx = goalX - entity.x;
  const dz = goalZ - entity.z;
  const dist = Math.hypot(dx, dz);

  if (dist <= 3.5) {
    moveGroundEntity(entity, dx, dz, speed, dt, env, { allowWater: true, swims: true });
    return;
  }

  const path = findVoxelPath(entity.x, entity.z, entity.y, goalX, goalZ, env, {
    allowWater: true,
    maxNodes: 120,
  });

  if (path.length > 0) {
    const wp = path[0];
    moveGroundEntity(entity, wp.x - entity.x, wp.z - entity.z, speed, dt, env, {
      allowWater: true,
      swims: true,
    });
  } else {
    moveGroundEntity(entity, dx, dz, speed, dt, env, { allowWater: true, swims: true });
  }
}

function tryCastCombatOrSupportSpell(
  entity: WorldEntity,
  hostile: WorldEntity | null,
  env: EntityEnvironment,
): boolean {
  if (!env.spellSystem || !env.factionManager || !env.spawnEntity) return false;
  if (entity.spellCooldown > 0 || entity.mana < 20) return false;

  const race = (entity.kind === 'golem' ? 'dwarf' : entity.kind) as RaceId;
  const raceDef = RACE_DEFINITIONS[race];
  if (!raceDef) return false;

  const worldBridge = {
    getVoxel: env.getVoxel,
    setVoxelFromSimulation: env.setVoxel ?? (() => false),
    getBounds: env.getBounds,
  };

  // Support heal check first for elves / humans / injured allies
  const injured = findInjuredAlly(entity, env, 9);
  if (injured && (raceDef.supportSpell === 'heal_wave' || raceDef.primarySpell === 'nature_bloom')) {
    const spellId = raceDef.supportSpell === 'heal_wave' ? 'heal_wave' : 'nature_bloom';
    const def = SPELL_DEFINITIONS[spellId];
    if (entity.mana >= def.manaCost) {
      entity.mana -= def.manaCost;
      entity.spellCooldown = def.cooldown;
      entity.state = 'cast';
      entity.activityDetail = `Casting ${def.name} on ${injured.name}`;
      entity.stateTimer = 0.8;
      entity.stats.spellsCast++;
      grantEntityXp(entity, 10);
      env.spellSystem.castSpell(
        spellId,
        entity.x,
        entity.y + 1.1,
        entity.z,
        injured.x,
        injured.y + 0.5,
        injured.z,
        entity.id,
        entity.factionId,
        worldBridge,
        env.getAllEntities(),
        env.spawnEntity,
        env.factionManager,
      );
      return true;
    }
  }

  if (hostile) {
    const spellId = raceDef.primarySpell;
    const def = SPELL_DEFINITIONS[spellId];
    if (entity.mana >= def.manaCost) {
      entity.mana -= def.manaCost;
      entity.spellCooldown = def.cooldown;
      entity.state = 'cast';
      entity.activityDetail = `Casting ${def.name} at ${hostile.name}`;
      entity.stateTimer = 0.8;
      entity.stats.spellsCast++;
      grantEntityXp(entity, 12);
      env.spellSystem.castSpell(
        spellId,
        entity.x,
        entity.y + 1.1,
        entity.z,
        hostile.x,
        hostile.y + 0.5,
        hostile.z,
        entity.id,
        entity.factionId,
        worldBridge,
        env.getAllEntities(),
        env.spawnEntity,
        env.factionManager,
      );
      return true;
    }
  }

  return false;
}

/**
 * Unified AI for sentient races (Human, Elf, Orc, Dwarf, Dragonoid) and Rune Golems:
 * - Honors direct Commander orders (Move, Attack, Gather, Build, Patrol) via 2.5D A*.
 * - Dragonoids coexist with and command Dragons in combat & escort marches.
 * - Executes rich civilized life loops: build, gather->haul, distress rally, tactical retreat,
 *   night/fatigue rest, border patrols, guard sparring, socializing, and hostile raids.
 */
export const updateCitizenBehavior: EntityBehaviorFn = (entity, dt, env) => {
  applyGroundPhysics(entity, dt, env, {
    swims: entity.kind !== 'golem',
    amphibious: entity.kind === 'golem',
  });
  if (entity.dead) return;

  const species = ENTITY_SPECIES[entity.kind];
  const moveSpd = entity.stats?.moveSpeed ?? species.baseSpeed;
  const workSpd = entity.stats?.workSpeed ?? 1;
  entity.stateTimer -= dt;
  entity.mana = Math.min(entity.maxMana, entity.mana + 5.5 * dt);

  // 1. Direct Commander Orders (highest priority)
  if (entity.order) {
    const order = entity.order;

    if (order.type === 'move') {
      const dist = Math.hypot(order.x - entity.x, order.z - entity.z);
      if (dist <= 1.25) {
        entity.order = null;
        entity.state = 'idle';
        entity.activityDetail = 'Holding position';
        entity.vx = 0;
        entity.vz = 0;
        return;
      }
      if (entity.kind === 'dragonoid' && entity.commandCooldown <= 0) {
        commandNearbyDragons(entity, order, env, 28);
        entity.commandCooldown = 4.0;
      }
      entity.state = 'march';
      entity.activityDetail = `Marching to (${Math.round(order.x)}, ${Math.round(order.z)})`;
      moveTowardWithPath(entity, order.x, order.z, moveSpd * 1.15, dt, env);
      return;
    }

    if (order.type === 'attack') {
      const target = env.getAllEntities().find((e) => e.id === order.targetId && !e.dead);
      if (!target) {
        entity.order = null;
        entity.targetEntityId = null;
        return;
      }

      if (entity.kind === 'dragonoid' && entity.commandCooldown <= 0) {
        commandNearbyDragons(entity, { type: 'attack', targetId: target.id }, env, 36);
        entity.commandCooldown = 4.0;
      }

      entity.targetEntityId = target.id;
      const dx = target.x - entity.x;
      const dz = target.z - entity.z;
      const dist = Math.hypot(dx, dz);

      if (entity.role === 'mage' && dist < 11 && tryCastCombatOrSupportSpell(entity, target, env)) {
        return;
      }

      if (dist <= 1.75) {
        entity.state = 'hunt';
        entity.activityDetail = `Striking ${target.name}`;
        if (entity.attackCooldown <= 0) {
          const hit = computeMeleeDamage(entity, env.nextRandom);
          damageEntity(target, hit.amount, dx, dz, {
            attacker: entity,
            damageType: 'physical',
            isCrit: hit.isCrit,
            env,
          });
          entity.attackCooldown = 0.85;
          entity.animPhase += 2.2;
        }
        return;
      }

      entity.state = 'march';
      entity.activityDetail = `Charging ${target.name}`;
      moveTowardWithPath(entity, target.x, target.z, moveSpd * 1.2, dt, env);
      return;
    }

    if (order.type === 'gather') {
      const dist = Math.hypot(order.x + 0.5 - entity.x, order.z + 0.5 - entity.z);
      if (dist <= 2.3) {
        entity.state = 'gather';
        entity.activityDetail = 'Harvesting ordered resource';
        if (entity.stateTimer <= 0) {
          const wx = Math.floor(order.x);
          const wy = Math.floor(order.y);
          const wz = Math.floor(order.z);
          const id = env.getVoxel(wx, wy, wz);
          if (id !== undefined && id !== VoxelId.Air && id !== VoxelId.Bedrock && env.setVoxel) {
            env.setVoxel(wx, wy, wz, VoxelId.Air);
            const resKind = HARVEST_WOOD_BLOCKS.includes(id as 9)
              ? 'wood'
              : id === VoxelId.GlowCrystal
                ? 'crystal'
                : id === VoxelId.IronOre || id === VoxelId.CoalOre
                  ? 'ore'
                  : 'stone';
            if (entity.factionId && env.factionManager) {
              env.factionManager.addResource(entity.factionId, resKind, 4);
            }
            entity.stats.resourcesGathered += 4;
            grantEntityXp(entity, 8);
          }
          entity.order = null;
          entity.stateTimer = Math.max(0.45, 1.0 / workSpd);
        }
        return;
      }
      entity.state = 'march';
      entity.activityDetail = 'Moving to harvest site';
      moveTowardWithPath(entity, order.x + 0.5, order.z + 0.5, moveSpd, dt, env);
      return;
    }

    if (order.type === 'build' && env.settlementManager && env.setVoxel) {
      const settlement = env.settlementManager.get(order.settlementId);
      const job = settlement?.buildQueue.find(
        (j) => !j.completed && !j.cancelled && (!order.jobId || j.id === order.jobId),
      );
      if (!settlement || !job || job.placedCount >= job.blocks.length) {
        entity.order = null;
        return;
      }
      if (!job.assignedWorkerIds.includes(entity.id)) {
        job.assignedWorkerIds.push(entity.id);
      }
      const siteX = job.originX + 0.5;
      const siteZ = job.originZ + 0.5;
      if (Math.hypot(siteX - entity.x, siteZ - entity.z) > 5.5) {
        entity.state = 'march';
        entity.activityDetail = `Walking to build ${job.buildingType}`;
        moveTowardWithPath(entity, siteX, siteZ, moveSpd, dt, env);
        return;
      }
      entity.state = 'build';
      entity.activityDetail = `Building ${job.buildingType} (${job.placedCount}/${job.blocks.length})`;
      entity.vx = 0;
      entity.vz = 0;
      entity.animPhase += dt * 5;
      if (entity.stateTimer <= 0) {
        const bp = job.blocks[job.placedCount];
        if (bp) {
          env.setVoxel(job.originX + bp.dx, job.originY + bp.dy, job.originZ + bp.dz, bp.voxelId);
          job.placedCount++;
          entity.stats.blocksBuilt++;
          grantEntityXp(entity, 4);
          if (env.factionManager) {
            env.settlementManager.recordJobProgress(settlement.id, job.id, env.factionManager);
          }
        }
        entity.stateTimer = Math.max(0.16, 0.35 / workSpd);
      }
      return;
    }

    if (order.type === 'patrol') {
      if (entity.stance === 'aggressive') {
        const threat = findClosestHostile(entity, env, species.visionRange);
        if (threat) {
          entity.order = { type: 'attack', targetId: threat.id };
          return;
        }
      }
      const gx = order.leg === 'a' ? order.ax : order.bx;
      const gz = order.leg === 'a' ? order.az : order.bz;
      if (Math.hypot(gx - entity.x, gz - entity.z) <= 1.5) {
        order.leg = order.leg === 'a' ? 'b' : 'a';
      } else {
        entity.state = 'patrol';
        entity.activityDetail = 'Patrolling assigned route';
        moveTowardWithPath(entity, gx, gz, moveSpd, dt, env);
      }
      return;
    }
  }

  // 2. Tactical Retreat when critically wounded (trait-sensitive)
  const settlement =
    entity.settlementId && env.settlementManager ? env.settlementManager.get(entity.settlementId) : undefined;
  const retreatRatio =
    entity.trait === 'cautious'
      ? 0.38
      : entity.trait === 'brave' || entity.trait === 'fierce' || entity.kind === 'golem'
        ? 0.1
        : 0.24;

  if (
    entity.hp < entity.maxHp * retreatRatio &&
    entity.role !== 'guardian' &&
    entity.stance !== 'passive' &&
    settlement
  ) {
    const distHome = Math.hypot(settlement.centerX + 0.5 - entity.x, settlement.centerZ + 0.5 - entity.z);
    if (distHome > 4) {
      entity.state = 'retreat';
      entity.activityDetail = `Retreating to ${settlement.name}`;
      moveTowardWithPath(entity, settlement.centerX + 0.5, settlement.centerZ + 0.5, moveSpd * 1.25, dt, env);
      return;
    }
    entity.state = 'rest';
    entity.activityDetail = 'Recovering from wounds';
    entity.vx = 0;
    entity.vz = 0;
    entity.hp = Math.min(entity.maxHp, entity.hp + 7 * dt);
    return;
  }

  // 3. Stance Combat, Dragon Command, Mage Kiting & Spellcasting
  if (entity.stance !== 'passive') {
    const hostile = findClosestHostile(
      entity,
      env,
      entity.stance === 'defensive' ? 9 : species.visionRange,
    );

    if (entity.role === 'mage' && tryCastCombatOrSupportSpell(entity, hostile, env)) {
      return;
    }

    if (hostile) {
      const dx = hostile.x - entity.x;
      const dz = hostile.z - entity.z;
      const dist = Math.hypot(dx, dz);

      if (entity.kind === 'dragonoid' && entity.commandCooldown <= 0) {
        commandNearbyDragons(entity, { type: 'attack', targetId: hostile.id }, env, 36);
        entity.commandCooldown = 4.5;
      }

      // Workers flee from dangerous predators unless cornered or Dragonoid brave defenders
      if (
        entity.role === 'worker' &&
        hostile.kind !== 'sheep' &&
        !(entity.kind === 'dragonoid' && entity.trait === 'fierce')
      ) {
        entity.state = 'flee';
        entity.activityDetail = `Fleeing from ${hostile.name}`;
        moveGroundEntity(entity, -dx, -dz, moveSpd * 1.25, dt, env, { allowWater: true });
        return;
      }

      // Mages kite melee threats while spells recharge
      if (entity.role === 'mage' && dist < 4.5 && entity.spellCooldown > 0) {
        entity.state = 'retreat';
        entity.activityDetail = `Kiting ${hostile.name}`;
        moveGroundEntity(entity, -dx, -dz, moveSpd, dt, env, { allowWater: true, swims: true });
        return;
      }

      if (dist <= 1.75) {
        entity.state = 'hunt';
        entity.activityDetail = `Fighting ${hostile.name}`;
        if (entity.attackCooldown <= 0) {
          const hit = computeMeleeDamage(entity, env.nextRandom);
          damageEntity(hostile, hit.amount, dx, dz, {
            attacker: entity,
            damageType: 'physical',
            isCrit: hit.isCrit,
            env,
          });
          entity.attackCooldown = 0.88;
          entity.animPhase += 2.2;
        }
        return;
      }

      if (entity.stance === 'aggressive' || dist < 9) {
        entity.state = 'hunt';
        entity.activityDetail = `Pursuing ${hostile.name}`;
        entity.targetEntityId = hostile.id;
        moveTowardWithPath(entity, hostile.x, hostile.z, moveSpd * 1.15, dt, env);
        return;
      }
    }

    // Guards & Dragonoids rally toward distressed nearby allies
    if (entity.role === 'guard' || entity.kind === 'dragonoid') {
      const distressed = findDistressedAlly(entity, env, 22);
      if (distressed) {
        entity.state = 'rally';
        entity.activityDetail = `Rallying to aid ${distressed.name}`;
        moveTowardWithPath(entity, distressed.x, distressed.z, moveSpd * 1.2, dt, env);
        return;
      }
    }
  }

  // 4. Nighttime & Fatigue Rest Loop
  const tod = env.getTimeOfDay();
  const isNight = tod < 0.22 || tod > 0.78;
  if (
    entity.kind !== 'golem' &&
    (entity.energy < 0.22 || (isNight && entity.role !== 'guard' && settlement))
  ) {
    if (settlement) {
      const distHome = Math.hypot(settlement.centerX + 0.5 - entity.x, settlement.centerZ + 0.5 - entity.z);
      if (distHome > 5.5) {
        entity.state = 'march';
        entity.activityDetail = isNight ? 'Returning home for night' : 'Returning to rest';
        moveTowardWithPath(entity, settlement.centerX + 0.5, settlement.centerZ + 0.5, moveSpd, dt, env);
        return;
      }
    }
    entity.state = 'rest';
    entity.activityDetail = isNight ? 'Sleeping until dawn' : 'Recovering stamina';
    entity.vx = 0;
    entity.vz = 0;
    entity.energy = Math.min(1, entity.energy + 0.2 * dt);
    entity.hp = Math.min(entity.maxHp, entity.hp + 4.5 * dt);
    entity.animPhase += dt * 1.2;
    return;
  }

  // 5. Worker Autonomous Construction & Resource Gather -> Haul Loop
  if (entity.role === 'worker' && settlement && env.setVoxel) {
    // Drop off carried resources first if bag is full (>= 3)
    if (entity.carryResource && entity.carryResource.amount >= 3) {
      const centerX = settlement.centerX + 0.5;
      const centerZ = settlement.centerZ + 0.5;
      const distHome = Math.hypot(centerX - entity.x, centerZ - entity.z);
      if (distHome <= 3.2) {
        if (entity.factionId && env.factionManager) {
          env.factionManager.addResource(
            entity.factionId,
            entity.carryResource.kind,
            entity.carryResource.amount,
          );
        }
        entity.stats.resourcesGathered += entity.carryResource.amount;
        grantEntityXp(entity, entity.carryResource.amount * 3);
        entity.carryResource = null;
        entity.energy = Math.max(0.15, entity.energy - 0.08);
        entity.state = 'idle';
        entity.activityDetail = `Delivered cargo to ${settlement.name}`;
        return;
      }
      entity.state = 'haul';
      entity.activityDetail = `Hauling ${entity.carryResource.amount} ${entity.carryResource.kind} to town`;
      moveTowardWithPath(entity, centerX, centerZ, moveSpd * 0.95, dt, env);
      return;
    }

    const job = settlement.buildQueue.find(
      (j) => !j.completed && !j.cancelled && j.placedCount < j.blocks.length,
    );
    if (job) {
      if (!job.assignedWorkerIds.includes(entity.id)) {
        job.assignedWorkerIds.push(entity.id);
      }
      const siteX = job.originX + 0.5;
      const siteZ = job.originZ + 0.5;
      const dist = Math.hypot(siteX - entity.x, siteZ - entity.z);

      if (dist > 5.5) {
        entity.state = 'march';
        entity.activityDetail = `Walking to ${job.buildingType} site`;
        moveTowardWithPath(entity, siteX, siteZ, moveSpd, dt, env);
        return;
      }

      entity.state = 'build';
      entity.activityDetail = `Building ${job.buildingType} (${job.placedCount}/${job.blocks.length})`;
      entity.vx = 0;
      entity.vz = 0;
      entity.animPhase += dt * 5;
      if (entity.stateTimer <= 0) {
        const bp = job.blocks[job.placedCount];
        if (bp) {
          const bx = job.originX + bp.dx;
          const by = job.originY + bp.dy;
          const bz = job.originZ + bp.dz;
          env.setVoxel(bx, by, bz, bp.voxelId);
          job.placedCount++;
          entity.stats.blocksBuilt++;
          grantEntityXp(entity, 4);
          if (env.factionManager) {
            env.settlementManager?.recordJobProgress(settlement.id, job.id, env.factionManager);
          }
        }
        entity.stateTimer = Math.max(0.16, 0.35 / workSpd);
      }
      return;
    }

    // Gather wood or mineral blocks outside settlement core
    const harvestTarget =
      findNearbyVoxelOfType(env, entity.x, entity.y, entity.z, HARVEST_WOOD_BLOCKS, 14, 4) ??
      findNearbyVoxelOfType(env, entity.x, entity.y, entity.z, HARVEST_MINERAL_BLOCKS, 12, 3);

    if (
      harvestTarget &&
      Math.hypot(harvestTarget.wx - settlement.centerX, harvestTarget.wz - settlement.centerZ) > 5
    ) {
      const dx = harvestTarget.wx + 0.5 - entity.x;
      const dz = harvestTarget.wz + 0.5 - entity.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.3) {
        entity.state = 'gather';
        entity.activityDetail = 'Harvesting wood & stone';
        entity.vx = 0;
        entity.vz = 0;
        entity.animPhase += dt * 4.5;
        if (entity.stateTimer <= 0) {
          const matId = env.getVoxel(harvestTarget.wx, harvestTarget.wy, harvestTarget.wz);
          if (matId !== undefined && matId !== VoxelId.Air) {
            env.setVoxel(harvestTarget.wx, harvestTarget.wy, harvestTarget.wz, VoxelId.Air);
            const resKind = HARVEST_WOOD_BLOCKS.includes(matId as 9)
              ? 'wood'
              : matId === VoxelId.GlowCrystal
                ? 'crystal'
                : matId === VoxelId.IronOre || matId === VoxelId.CoalOre
                  ? 'ore'
                  : 'stone';
            if (entity.carryResource && entity.carryResource.kind === resKind) {
              entity.carryResource.amount += 3;
            } else {
              entity.carryResource = { kind: resKind, amount: 3 };
            }
            entity.energy = Math.max(0.1, entity.energy - 0.06);
          }
          entity.stateTimer = Math.max(0.5, 1.1 / workSpd);
        }
        return;
      }
      entity.state = 'march';
      entity.activityDetail = 'Heading to timber/ore vein';
      moveTowardWithPath(entity, harvestTarget.wx + 0.5, harvestTarget.wz + 0.5, moveSpd, dt, env);
      return;
    }
  }

  // 6. Idle Civilized Routines: Border Patrols, Guard Sparring, Warband Raids & Town Socializing
  if (settlement && (entity.role === 'guard' || entity.role === 'guardian')) {
    // Periodic warband raid if aggressive faction has multiple idle guards & hostile town exists
    if (
      entity.stateTimer <= 0 &&
      entity.stance === 'aggressive' &&
      entity.factionId &&
      env.settlementManager &&
      env.factionManager &&
      env.nextRandom() < 0.08
    ) {
      const alliedGuards = env
        .getAllEntities()
        .filter((e) => !e.dead && e.settlementId === settlement.id && e.role === 'guard');
      const rival = env
        .settlementManager.getAll()
        .find((s) => s.id !== settlement.id && env.factionManager!.areHostile(entity.factionId, s.factionId));
      if (alliedGuards.length >= 2 && rival && Math.hypot(rival.centerX - entity.x, rival.centerZ - entity.z) < 95) {
        entity.order = { type: 'move', x: rival.centerX + 0.5, y: rival.centerY, z: rival.centerZ + 0.5 };
        entity.activityDetail = `Raiding ${rival.name}`;
        return;
      }
    }

    // Spar with adjacent idle guard to gain combat XP
    const sparPartner = env.getAllEntities().find(
      (e) =>
        !e.dead &&
        e.id !== entity.id &&
        e.factionId === entity.factionId &&
        (e.role === 'guard' || e.role === 'guardian') &&
        e.state !== 'hunt' &&
        Math.hypot(e.x - entity.x, e.z - entity.z) < 2.2,
    );
    if (sparPartner && entity.stateTimer <= 0 && env.nextRandom() < 0.3) {
      entity.state = 'train';
      entity.activityDetail = `Sparring with ${sparPartner.name}`;
      entity.vx = 0;
      entity.vz = 0;
      entity.animPhase += dt * 6;
      grantEntityXp(entity, 3);
      entity.stateTimer = 2.5;
      return;
    }
  }

  // Town Socializing between peaceful neighbors
  if (entity.stateTimer <= 0 && env.nextRandom() < 0.25) {
    const neighbor = env.getAllEntities().find(
      (e) =>
        !e.dead &&
        e.id !== entity.id &&
        e.factionId &&
        e.factionId === entity.factionId &&
        Math.hypot(e.x - entity.x, e.z - entity.z) < 3.5,
    );
    if (neighbor) {
      entity.state = 'socialize';
      entity.activityDetail = `Conversing with ${neighbor.name}`;
      entity.vx = 0;
      entity.vz = 0;
      entity.energy = Math.min(1, entity.energy + 0.08 * dt);
      entity.stateTimer = 2.2 + env.nextRandom() * 2.0;
      return;
    }
  }

  if (entity.stateTimer <= 0) {
    entity.yaw += (env.nextRandom() - 0.5) * 2.2;
    entity.stateTimer = 2.5 + env.nextRandom() * 3.5;
  }

  const anchorX = settlement ? settlement.centerX + 0.5 : entity.homeX;
  const anchorZ = settlement ? settlement.centerZ + 0.5 : entity.homeZ;
  const homeRadius = entity.role === 'guard' ? 14 : 18;
  const homeDx = anchorX - entity.x;
  const homeDz = anchorZ - entity.z;
  const dirX = homeDx * homeDx + homeDz * homeDz > homeRadius * homeRadius ? homeDx : Math.sin(entity.yaw);
  const dirZ = homeDx * homeDx + homeDz * homeDz > homeRadius * homeRadius ? homeDz : Math.cos(entity.yaw);

  entity.state = entity.role === 'guard' || entity.role === 'guardian' ? 'patrol' : 'wander';
  entity.activityDetail =
    entity.state === 'patrol' ? 'Patrolling settlement perimeter' : 'Strolling through town';
  moveGroundEntity(entity, dirX, dirZ, moveSpd * 0.65, dt, env, {
    allowWater: true,
    swims: entity.kind !== 'golem',
  });
};
