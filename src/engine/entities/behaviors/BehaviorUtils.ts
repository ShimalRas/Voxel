import type { DamagePopup, DamageType, EntityKind, EntityRole, WorldEntity } from '../../../types/entity';
import { VoxelId } from '../../../types/voxel';
import type { WorldBounds } from '../../../types/world';
import type { FactionManager } from '../../civilization/FactionManager';
import type { SettlementManager } from '../../civilization/SettlementManager';
import type { ColumnDiagnosticInfo } from '../../generation/WorldGenerator';
import type { SpellSystem } from '../../magic/SpellSystem';
import { defaultVoxelRegistry } from '../../voxels/VoxelRegistry';
import { grantEntityXp } from '../EntityStats';

export interface EntityEnvironment {
  getVoxel(wx: number, wy: number, wz: number): number | undefined;
  setVoxel?(wx: number, wy: number, wz: number, voxelId: number): boolean;
  sampleColumnInfo(wx: number, wz: number): ColumnDiagnosticInfo;
  getBounds(): WorldBounds;
  getSeaLevel(): number;
  getTimeOfDay(): number;
  getAllEntities(): ReadonlyArray<WorldEntity>;
  queryEntities?(x: number, z: number, radius: number): ReadonlyArray<WorldEntity>;
  onEntityUpdated?(entity: WorldEntity): void;
  nextRandom(): number;
  factionManager?: FactionManager;
  settlementManager?: SettlementManager;
  spellSystem?: SpellSystem;
  onDamagePopup?: (popup: DamagePopup) => void;
  spawnEntity?: (
    kind: EntityKind,
    x: number,
    y: number,
    z: number,
    opts?: { factionId?: string | null; settlementId?: string | null; role?: EntityRole },
  ) => WorldEntity | null;
}

export interface DamageOptions {
  attacker?: WorldEntity | null;
  damageType?: DamageType;
  ignoreDefense?: boolean;
  isCrit?: boolean;
  onDamagePopup?: (popup: DamagePopup) => void;
  env?: EntityEnvironment;
}

export interface DamageResult {
  actualDamage: number;
  killed: boolean;
}

export type EntityBehaviorFn = (
  entity: WorldEntity,
  dt: number,
  env: EntityEnvironment,
) => void;

export interface GroundSample {
  y: number;
  inWater: boolean;
  waterSurfaceY: number;
  isHazard: boolean;
  loaded: boolean;
}

const GRAVITY = 24;
const SAFE_FALL_HEIGHT = 4.5;
const FALL_DAMAGE_PER_BLOCK = 14;
const LAVA_DAMAGE_PER_SEC = 48;
const DROWNING_DAMAGE_PER_SEC = 16;

let nextPopupSeq = 1;

export function computeMeleeDamage(
  attacker: WorldEntity,
  rng: () => number,
): { amount: number; isCrit: boolean } {
  const variance = 0.92 + rng() * 0.18;
  const isCrit = rng() < (attacker.stats?.critChance ?? 0.08);
  const base = attacker.stats?.attackPower ?? 10;
  const amount = Math.max(1, Math.round(base * variance * (isCrit ? 1.65 : 1)));
  return { amount, isCrit };
}

export function damageEntity(
  entity: WorldEntity,
  amount: number,
  knockX = 0,
  knockZ = 0,
  opts?: DamageOptions,
): DamageResult {
  if (entity.dead || amount <= 0) {
    return { actualDamage: 0, killed: false };
  }

  const damageType: DamageType = opts?.damageType ?? 'physical';
  const prevHurt = entity.hurtTimer;
  let mitigated = amount;

  if (!opts?.ignoreDefense && entity.stats) {
    if (damageType === 'physical') {
      mitigated = amount * (100 / (100 + entity.stats.defense * 2.5));
    } else if (damageType === 'fire' || damageType === 'lava') {
      const fireFactor = Math.max(0.05, 1 - (entity.stats.fireResistance ?? 0));
      mitigated = amount * fireFactor * (100 / (100 + entity.stats.magicResist * 1.8));
    } else if (damageType === 'frost' || damageType === 'lightning' || damageType === 'nature') {
      mitigated = amount * (100 / (100 + entity.stats.magicResist * 2.2));
    }
  }

  const isContinuousHazard = damageType === 'lava' || damageType === 'drown';
  const actualDamage = isContinuousHazard ? mitigated : Math.max(1, Math.round(mitigated));

  entity.hp = Math.max(0, entity.hp - actualDamage);
  entity.hurtTimer = 0.35;

  if (entity.stats) {
    entity.stats.damageTaken = Math.round((entity.stats.damageTaken + actualDamage) * 10) / 10;
  }

  const attacker = opts?.attacker ?? null;
  if (attacker && attacker.stats) {
    attacker.stats.damageDealt = Math.round((attacker.stats.damageDealt + actualDamage) * 10) / 10;
    grantEntityXp(attacker, Math.max(2, Math.round(actualDamage * 0.25)));
  }

  const emitPopup = opts?.onDamagePopup ?? opts?.env?.onDamagePopup;
  const shownVal = Math.round(actualDamage);
  if (emitPopup && (!isContinuousHazard || prevHurt <= 0.12) && shownVal >= 1) {
    emitPopup({
      id: `dmg-${nextPopupSeq++}`,
      x: entity.x,
      y: entity.y + (entity.role === 'dragon' ? 2.4 : 1.75),
      z: entity.z,
      amount: shownVal,
      isCrit: Boolean(opts?.isCrit),
      isHeal: false,
      damageType,
      age: 0,
      duration: opts?.isCrit ? 1.05 : 0.85,
    });
  }

  if (knockX !== 0 || knockZ !== 0) {
    const len = Math.hypot(knockX, knockZ) || 1;
    entity.vx = (knockX / len) * 3.8;
    entity.vz = (knockZ / len) * 3.8;
    if (entity.grounded) {
      entity.vy = Math.max(entity.vy, 4.2);
      entity.grounded = false;
      entity.fallStartY = entity.y;
    }
  }

  let killed = false;
  if (entity.hp <= 0) {
    killed = true;
    entity.hp = 0;
    entity.dead = true;
    entity.state = 'dead';
    entity.activityDetail = 'Slain';
    entity.deathTimer = 1.4;
    entity.vx = 0;
    entity.vz = 0;
    entity.targetEntityId = null;

    if (attacker && !attacker.dead && attacker.stats) {
      attacker.stats.kills++;
      grantEntityXp(attacker, 45);
    }
  }

  return { actualDamage, killed };
}

export function healEntity(
  entity: WorldEntity,
  amount: number,
  onDamagePopup?: (popup: DamagePopup) => void,
): number {
  if (entity.dead || amount <= 0) return 0;
  const before = entity.hp;
  entity.hp = Math.min(entity.maxHp, entity.hp + amount);
  const healed = Math.round(entity.hp - before);
  if (healed >= 1 && onDamagePopup) {
    onDamagePopup({
      id: `heal-${nextPopupSeq++}`,
      x: entity.x,
      y: entity.y + (entity.role === 'dragon' ? 2.4 : 1.75),
      z: entity.z,
      amount: healed,
      isCrit: false,
      isHeal: true,
      damageType: 'nature',
      age: 0,
      duration: 0.85,
    });
  }
  return healed;
}

/**
 * Queries actual voxel geometry beneath/around (x, z) near approxY so entities walk on
 * user-edited terrain, bridges, and roofs, falling back to procedural surfaceY if unloaded.
 */
export function sampleGroundAt(
  env: EntityEnvironment,
  x: number,
  z: number,
  approxY: number,
): GroundSample {
  const wx = Math.floor(x);
  const wz = Math.floor(z);
  const bounds = env.getBounds();

  const startY = Math.min(bounds.maxY, Math.max(bounds.minY + 1, Math.floor(approxY) + 4));
  const endY = Math.max(bounds.minY, Math.floor(approxY) - 24);

  const probeTest = env.getVoxel(wx, Math.min(bounds.maxY, Math.max(bounds.minY, Math.floor(approxY))), wz);
  if (probeTest === undefined) {
    const col = env.sampleColumnInfo(wx, wz);
    const waterY = env.getSeaLevel();
    const inWater = col.surfaceY < waterY;
    return {
      y: inWater ? waterY + 0.5 : col.surfaceY + 1,
      inWater,
      waterSurfaceY: waterY + 0.88,
      isHazard: false,
      loaded: false,
    };
  }

  let topWaterY = -1;
  for (let wy = startY; wy >= endY; wy--) {
    const id = env.getVoxel(wx, wy, wz);
    if (id === undefined) continue;
    if (id === VoxelId.Water && wy + 0.88 > topWaterY) {
      topWaterY = wy + 0.88;
    }
    if (id === VoxelId.Lava) {
      return {
        y: wy + 0.75,
        inWater: false,
        waterSurfaceY: -1,
        isHazard: true,
        loaded: true,
      };
    }
    if (defaultVoxelRegistry.isCollidable(id)) {
      const aboveId = env.getVoxel(wx, wy + 1, wz);
      if (aboveId === undefined || !defaultVoxelRegistry.isCollidable(aboveId)) {
        const inWater = topWaterY >= wy + 1 || aboveId === VoxelId.Water;
        return {
          y: wy + 1,
          inWater,
          waterSurfaceY: inWater ? Math.max(topWaterY, wy + 1.88) : -1,
          isHazard: aboveId === VoxelId.Lava,
          loaded: true,
        };
      }
    }
  }

  const col = env.sampleColumnInfo(wx, wz);
  const inWater = topWaterY > 0 || col.surfaceY < env.getSeaLevel();
  return {
    y: Math.max(0, col.surfaceY + 1),
    inWater,
    waterSurfaceY: topWaterY > 0 ? topWaterY : env.getSeaLevel() + 0.88,
    isHazard: false,
    loaded: true,
  };
}

/**
 * Applies vertical gravity, fall damage, buoyancy, drowning, and lava hazard burns to grounded creatures.
 */
export function applyGroundPhysics(
  entity: WorldEntity,
  dt: number,
  env: EntityEnvironment,
  options: { amphibious?: boolean; swims?: boolean } = {},
): GroundSample {
  const sample = sampleGroundAt(env, entity.x, entity.z, entity.y);

  // Check if voxel directly at entity's feet/torso is lava or water
  const wx = Math.floor(entity.x);
  const wy = Math.floor(entity.y + 0.15);
  const wz = Math.floor(entity.z);
  const bodyVoxel = env.getVoxel(wx, wy, wz);
  const feetVoxel = env.getVoxel(wx, wy - 1, wz);

  const touchingLava = sample.isHazard || bodyVoxel === VoxelId.Lava || feetVoxel === VoxelId.Lava;
  const inWater = sample.inWater || bodyVoxel === VoxelId.Water;

  if (touchingLava) {
    damageEntity(entity, LAVA_DAMAGE_PER_SEC * dt, 0, 0, { damageType: 'lava', env });
    if (!entity.dead && entity.grounded) {
      entity.vy = 5.8;
      entity.grounded = false;
      entity.fallStartY = entity.y;
    }
  }

  // Target floor Y (swimmers float near water surface; land animals sink to underwater bed if stuck)
  const targetFloorY =
    inWater && options.swims && sample.waterSurfaceY > sample.y + 0.4
      ? sample.waterSurfaceY - 0.55
      : sample.y;

  // Vertical integration (gravity / buoyancy)
  if (entity.y > targetFloorY + 0.08 || entity.vy > 0) {
    if (entity.grounded) {
      entity.grounded = false;
      entity.fallStartY = entity.y;
    } else if (entity.y > entity.fallStartY) {
      entity.fallStartY = entity.y;
    }

    const effectiveGravity = inWater ? GRAVITY * 0.28 : GRAVITY;
    entity.vy -= effectiveGravity * dt;
    if (inWater && options.swims && entity.y < targetFloorY) {
      entity.vy += 18 * dt;
    }
    entity.y += entity.vy * dt;

    if (entity.y <= targetFloorY) {
      const fallDistance = entity.fallStartY - targetFloorY;
      entity.y = targetFloorY;
      entity.vy = 0;
      entity.grounded = true;
      entity.fallStartY = targetFloorY;

      if (fallDistance > SAFE_FALL_HEIGHT && !inWater) {
        damageEntity(entity, (fallDistance - SAFE_FALL_HEIGHT) * FALL_DAMAGE_PER_BLOCK, 0, 0, {
          damageType: 'fall',
          ignoreDefense: true,
          env,
        });
      }
    }
  } else {
    entity.y = targetFloorY;
    entity.vy = 0;
    entity.grounded = true;
    entity.fallStartY = targetFloorY;
  }

  // Breathing / drowning check
  const headVoxel = env.getVoxel(Math.floor(entity.x), Math.floor(entity.y + 0.85), Math.floor(entity.z));
  const headSubmerged = headVoxel === VoxelId.Water;

  if (headSubmerged && !options.amphibious && !options.swims) {
    entity.breath = Math.max(0, entity.breath - 0.18 * dt);
    if (entity.breath <= 0) {
      damageEntity(entity, DROWNING_DAMAGE_PER_SEC * dt, 0, 0, {
        damageType: 'drown',
        ignoreDefense: true,
        env,
      });
    }
  } else {
    entity.breath = Math.min(1, entity.breath + 0.35 * dt);
  }

  return sample;
}

export function findNearestEntity(
  self: WorldEntity,
  env: EntityEnvironment,
  kinds: ReadonlyArray<EntityKind>,
  maxRange: number,
): { entity: WorldEntity; distSq: number } | null {
  let best: WorldEntity | null = null;
  let bestDistSq = maxRange * maxRange;

  for (const other of env.queryEntities?.(self.x, self.z, maxRange) ?? env.getAllEntities()) {
    if (other.id === self.id || other.dead) continue;
    if (!kinds.includes(other.kind)) continue;
    const dx = other.x - self.x;
    const dz = other.z - self.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = other;
    }
  }

  return best ? { entity: best, distSq: bestDistSq } : null;
}

export function computeFlockingVector(
  self: WorldEntity,
  env: EntityEnvironment,
  sameKindRange: number,
): { x: number; z: number; neighborCount: number } {
  let cohX = 0;
  let cohZ = 0;
  let sepX = 0;
  let sepZ = 0;
  let count = 0;
  const maxRangeSq = sameKindRange * sameKindRange;

  for (const other of env.queryEntities?.(self.x, self.z, sameKindRange) ?? env.getAllEntities()) {
    if (other.id === self.id || other.dead || other.kind !== self.kind) continue;
    const dx = other.x - self.x;
    const dz = other.z - self.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > maxRangeSq || d2 < 0.0001) continue;

    count++;
    cohX += other.x;
    cohZ += other.z;

    if (d2 < 5.5) {
      const inv = 1 / Math.sqrt(d2);
      sepX -= dx * inv;
      sepZ -= dz * inv;
    }
  }

  if (count === 0) return { x: 0, z: 0, neighborCount: 0 };

  const avgX = cohX / count - self.x;
  const avgZ = cohZ / count - self.z;
  const len = Math.hypot(avgX, avgZ) || 1;
  return {
    x: (avgX / len) * 0.7 + sepX * 1.15,
    z: (avgZ / len) * 0.7 + sepZ * 1.15,
    neighborCount: count,
  };
}

export function findNearbyVoxelOfType(
  env: EntityEnvironment,
  cx: number,
  cy: number,
  cz: number,
  targetIds: ReadonlyArray<number>,
  horizRadius: number,
  vertRadius: number,
): { wx: number; wy: number; wz: number } | null {
  const bx = Math.floor(cx);
  const by = Math.floor(cy);
  const bz = Math.floor(cz);
  let bestDistSq = Infinity;
  let best: { wx: number; wy: number; wz: number } | null = null;

  for (let dy = -vertRadius; dy <= vertRadius; dy++) {
    for (let dz = -horizRadius; dz <= horizRadius; dz++) {
      for (let dx = -horizRadius; dx <= horizRadius; dx++) {
        const id = env.getVoxel(bx + dx, by + dy, bz + dz);
        if (id !== undefined && targetIds.includes(id)) {
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            best = { wx: bx + dx, wy: by + dy, wz: bz + dz };
          }
        }
      }
    }
  }
  return best;
}

const STEER_CANDIDATE_ANGLES = [0, 0.55, -0.55, 1.15, -1.15, 2.0, -2.0, Math.PI] as const;

/**
 * Multi-ray local steering that probes ahead for lava hazards, deep cliffs, and water
 * so entities smoothly route around obstacles rather than jittering at edges.
 */
export function moveGroundEntity(
  entity: WorldEntity,
  dirX: number,
  dirZ: number,
  speed: number,
  dt: number,
  env: EntityEnvironment,
  options: { allowWater?: boolean; swims?: boolean; faceMovement?: boolean; avoidCliffs?: boolean } = {},
): boolean {
  if (entity.dead) return false;

  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-4) {
    entity.vx = 0;
    entity.vz = 0;
    return false;
  }

  const desiredAngle = Math.atan2(dirX / len, dirZ / len);
  const bounds = env.getBounds();
  const stepDist = Math.max(0.55, speed * dt);

  let chosenNx = 0;
  let chosenNz = 0;
  let chosenSample: GroundSample | null = null;

  for (const offset of STEER_CANDIDATE_ANGLES) {
    const angle = desiredAngle + offset;
    const nx = Math.sin(angle);
    const nz = Math.cos(angle);
    const probeX = entity.x + nx * Math.max(0.75, stepDist);
    const probeZ = entity.z + nz * Math.max(0.75, stepDist);

    if (
      probeX < bounds.minX + 1.5 ||
      probeX > bounds.maxX - 1.5 ||
      probeZ < bounds.minZ + 1.5 ||
      probeZ > bounds.maxZ - 1.5
    ) {
      continue;
    }

    const s = sampleGroundAt(env, probeX, probeZ, entity.y);
    if (s.isHazard) continue;
    if (!options.allowWater && s.inWater) continue;
    if (s.y - entity.y > 1.3) continue; // Wall too steep to step up
    if (options.avoidCliffs !== false && entity.grounded && entity.y - s.y > 3.8 && !s.inWater) {
      continue; // Avoid jumping blindly off tall cliffs
    }

    chosenNx = nx;
    chosenNz = nz;
    chosenSample = s;
    break;
  }

  if (!chosenSample) {
    entity.vx = 0;
    entity.vz = 0;
    entity.yaw += 1.4 * dt * 10;
    return false;
  }

  const nextX = entity.x + chosenNx * speed * dt;
  const nextZ = entity.z + chosenNz * speed * dt;
  const stepSample = sampleGroundAt(env, nextX, nextZ, entity.y);

  if (stepSample.isHazard || stepSample.y - entity.y > 1.35) {
    entity.vx = 0;
    entity.vz = 0;
    return false;
  }

  entity.x = nextX;
  entity.z = nextZ;
  entity.vx = chosenNx * speed;
  entity.vz = chosenNz * speed;

  // Step up cleanly onto 1-voxel ledges when grounded
  if (entity.grounded && stepSample.y > entity.y && stepSample.y - entity.y <= 1.3) {
    entity.y = Math.min(stepSample.y, entity.y + 9 * dt);
  }

  if (options.faceMovement !== false) {
    const targetYaw = Math.atan2(chosenNx, chosenNz);
    entity.yaw = lerpAngle(entity.yaw, targetYaw, Math.min(1, 10 * dt));
  }
  entity.animPhase += speed * dt * 2.6;
  return true;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
