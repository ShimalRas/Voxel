import type { DamagePopup, DamageType, EntityKind, EntityRole, WorldEntity } from '../../types/entity';
import type {
  LightningBeam,
  MagicProjectile,
  SpellEffectBurst,
  SpellId,
  WaypointMarker,
} from '../../types/magic';
import { VoxelId } from '../../types/voxel';
import type { WorldBounds } from '../../types/world';
import type { FactionManager } from '../civilization/FactionManager';
import { damageEntity, healEntity } from '../entities/behaviors/BehaviorUtils';
import { SPELL_DEFINITIONS } from './SpellDefinitions';

export interface SpellWorldInterface {
  getVoxel(wx: number, wy: number, wz: number): number | undefined;
  setVoxelFromSimulation(wx: number, wy: number, wz: number, voxelId: number): boolean;
  getBounds(): WorldBounds;
}

export type EntitySpawnCallback = (
  kind: EntityKind,
  x: number,
  y: number,
  z: number,
  opts?: { factionId?: string | null; settlementId?: string | null; role?: EntityRole },
) => WorldEntity | null;

export interface SerializedSpellState {
  nextId: number;
  projectiles: MagicProjectile[];
  bursts: SpellEffectBurst[];
  lightningBolts: LightningBeam[];
  waypoints: WaypointMarker[];
}

/**
 * Manages flying magic projectiles, instant bolts, elemental terrain transformations,
 * area healing/damage bursts, and active commander waypoint beacons.
 */
export class SpellSystem {
  readonly projectiles: MagicProjectile[] = [];
  readonly bursts: SpellEffectBurst[] = [];
  readonly lightningBolts: LightningBeam[] = [];
  readonly waypoints: WaypointMarker[] = [];
  readonly damagePopups: DamagePopup[] = [];
  private nextId = 1;

  clear(): void {
    this.projectiles.length = 0;
    this.bursts.length = 0;
    this.lightningBolts.length = 0;
    this.waypoints.length = 0;
    this.damagePopups.length = 0;
    this.nextId = 1;
  }

  addDamagePopup(popup: DamagePopup): void {
    this.damagePopups.push(popup);
    if (this.damagePopups.length > 48) {
      this.damagePopups.shift();
    }
  }

  addWaypoint(x: number, y: number, z: number, color = '#38bdf8'): void {
    this.waypoints.push({ x, y, z, color, age: 0, duration: 1.6 });
  }

  addBurst(x: number, y: number, z: number, maxRadius: number, color: string, duration = 0.55): void {
    this.bursts.push({
      id: `burst-${this.nextId++}`,
      x,
      y,
      z,
      maxRadius,
      color,
      age: 0,
      duration,
    });
  }

  castSpell(
    spellId: SpellId,
    originX: number,
    originY: number,
    originZ: number,
    targetX: number,
    targetY: number,
    targetZ: number,
    casterId: string | null,
    factionId: string | null,
    world: SpellWorldInterface,
    entities: ReadonlyArray<WorldEntity>,
    spawnEntity: EntitySpawnCallback,
    factionManager: FactionManager,
  ): void {
    const def = SPELL_DEFINITIONS[spellId];

    // Instant spells resolve immediately
    if (spellId === 'lightning' || spellId === 'heal_wave' || spellId === 'nature_bloom' || spellId === 'summon_golem') {
      this.applySpellImpact(
        spellId,
        targetX,
        targetY,
        targetZ,
        casterId,
        factionId,
        world,
        entities,
        spawnEntity,
        factionManager,
      );
      return;
    }

    // Meteor descends steeply from the sky
    const startX = spellId === 'meteor' ? targetX - 6 : originX;
    const startY = spellId === 'meteor' ? Math.min(world.getBounds().maxY - 1, targetY + 24) : originY;
    const startZ = spellId === 'meteor' ? targetZ - 6 : originZ;

    const dx = targetX - startX;
    const dy = targetY - startY;
    const dz = targetZ - startZ;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const speed = def.speed;

    this.projectiles.push({
      id: `proj-${this.nextId++}`,
      spellId,
      casterId,
      factionId,
      x: startX,
      y: startY,
      z: startZ,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      vz: (dz / dist) * speed,
      targetX,
      targetY,
      targetZ,
      color: def.color,
      radius: spellId === 'meteor' ? 0.75 : 0.32,
      ttl: Math.max(0.25, dist / speed + 0.15),
    });
  }

  step(
    dt: number,
    world: SpellWorldInterface,
    entities: ReadonlyArray<WorldEntity>,
    spawnEntity: EntitySpawnCallback,
    factionManager: FactionManager,
  ): void {
    // Advance projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.ttl -= dt;

      const hitBlock = world.getVoxel(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
      const arrived =
        p.ttl <= 0 ||
        Math.hypot(p.x - p.targetX, p.y - p.targetY, p.z - p.targetZ) < 0.75 ||
        (hitBlock !== undefined && hitBlock !== VoxelId.Air && hitBlock !== VoxelId.Water && hitBlock !== VoxelId.Wildflower && p.ttl < 1.2);

      if (arrived) {
        this.applySpellImpact(
          p.spellId,
          p.x,
          p.y,
          p.z,
          p.casterId,
          p.factionId,
          world,
          entities,
          spawnEntity,
          factionManager,
        );
        this.projectiles.splice(i, 1);
      }
    }

    // Advance bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].age += dt;
      if (this.bursts[i].age >= this.bursts[i].duration) {
        this.bursts.splice(i, 1);
      }
    }

    // Advance lightning bolts
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].age += dt;
      if (this.lightningBolts[i].age >= this.lightningBolts[i].duration) {
        this.lightningBolts.splice(i, 1);
      }
    }

    // Advance waypoints
    for (let i = this.waypoints.length - 1; i >= 0; i--) {
      this.waypoints[i].age += dt;
      if (this.waypoints[i].age >= this.waypoints[i].duration) {
        this.waypoints.splice(i, 1);
      }
    }

    // Float & age damage popups
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const p = this.damagePopups[i];
      p.age += dt;
      p.y += dt * 1.35;
      if (p.age >= p.duration) {
        this.damagePopups.splice(i, 1);
      }
    }
  }

  applySpellImpact(
    spellId: SpellId,
    ix: number,
    iy: number,
    iz: number,
    casterId: string | null,
    factionId: string | null,
    world: SpellWorldInterface,
    entities: ReadonlyArray<WorldEntity>,
    spawnEntity: EntitySpawnCallback,
    factionManager: FactionManager,
  ): void {
    const def = SPELL_DEFINITIONS[spellId];
    const wx = Math.floor(ix);
    const wy = Math.floor(iy);
    const wz = Math.floor(iz);
    const bounds = world.getBounds();

    this.addBurst(ix, iy, iz, def.radius, def.color, spellId === 'meteor' ? 0.9 : 0.55);

    if (spellId === 'lightning') {
      this.lightningBolts.push({
        id: `bolt-${this.nextId++}`,
        x: ix,
        y: iy,
        z: iz,
        color: def.color,
        age: 0,
        duration: 0.35,
      });
    }

    const caster = casterId ? entities.find((e) => e.id === casterId) ?? null : null;
    const popupEmit = (p: DamagePopup) => this.addDamagePopup(p);
    const spellDamageType: DamageType =
      spellId === 'frost_nova' ? 'frost' : spellId === 'lightning' ? 'lightning' : 'fire';
    const magicMult = caster ? 1 + (caster.stats?.magicPower ?? 0) * 0.015 : 1;

    // Helper: check whether target entity should be harmed (avoid friendly fire inside allied factions & Dragon-Dragonoid kin)
    const canHarm = (target: WorldEntity): boolean => {
      if (target.dead || target.id === casterId) return false;
      if (caster?.role === 'dragon' && (target.kind === 'dragonoid' || target.role === 'dragon')) {
        return false;
      }
      if (caster?.kind === 'dragonoid' && target.role === 'dragon') {
        return false;
      }
      if (factionId && target.factionId) {
        return !factionManager.areAllied(factionId, target.factionId);
      }
      return true;
    };

    // Entity effects
    const rSq = def.radius * def.radius;
    for (const ent of entities) {
      if (ent.dead) continue;
      const dx = ent.x - ix;
      const dy = ent.y - iy;
      const dz = ent.z - iz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > rSq) continue;

      if (spellId === 'heal_wave' || spellId === 'nature_bloom') {
        const isFriendly = !factionId || !ent.factionId || factionManager.areAllied(factionId, ent.factionId);
        if (isFriendly) {
          healEntity(ent, Math.round(42 * magicMult), popupEmit);
          ent.energy = Math.min(1, ent.energy + 0.35);
        }
      } else if (def.damage > 0 && canHarm(ent)) {
        const falloff = 1 - Math.sqrt(d2) / (def.radius + 0.5);
        damageEntity(ent, Math.round(def.damage * magicMult * Math.max(0.35, falloff)), dx, dz, {
          attacker: caster,
          damageType: spellDamageType,
          onDamagePopup: popupEmit,
        });
      }
    }

    // Terrain & fluid effects
    const ri = Math.ceil(def.radius);
    if (spellId === 'fireball') {
      for (let dy = -1; dy <= 2; dy++) {
        for (let dz = -ri; dz <= ri; dz++) {
          for (let dx = -ri; dx <= ri; dx++) {
            if (dx * dx + dz * dz > ri * ri) continue;
            const tx = wx + dx;
            const ty = wy + dy;
            const tz = wz + dz;
            if (ty <= bounds.minY || ty > bounds.maxY) continue;
            const id = world.getVoxel(tx, ty, tz);
            if (id === VoxelId.Ice || id === VoxelId.Snow) {
              world.setVoxelFromSimulation(tx, ty, tz, id === VoxelId.Ice ? VoxelId.Water : VoxelId.Air);
            } else if (id === VoxelId.Leaves || id === VoxelId.PineLeaves || id === VoxelId.BlossomLeaves || id === VoxelId.Wildflower) {
              world.setVoxelFromSimulation(tx, ty, tz, VoxelId.Air);
            }
          }
        }
      }
      if (wy >= bounds.minY + 1) {
        world.setVoxelFromSimulation(wx, wy, wz, VoxelId.Lava);
      }
    } else if (spellId === 'frost_nova') {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dz = -ri; dz <= ri; dz++) {
          for (let dx = -ri; dx <= ri; dx++) {
            if (dx * dx + dz * dz > ri * ri) continue;
            const tx = wx + dx;
            const ty = wy + dy;
            const tz = wz + dz;
            if (ty <= bounds.minY || ty >= bounds.maxY) continue;
            const id = world.getVoxel(tx, ty, tz);
            if (id === VoxelId.Water) {
              world.setVoxelFromSimulation(tx, ty, tz, VoxelId.Ice);
            } else if (id !== undefined && id !== VoxelId.Air && id !== VoxelId.Lava) {
              const above = world.getVoxel(tx, ty + 1, tz);
              if (above === VoxelId.Air && Math.abs(dx) + Math.abs(dz) <= ri) {
                world.setVoxelFromSimulation(tx, ty + 1, tz, VoxelId.Snow);
              }
            }
          }
        }
      }
    } else if (spellId === 'nature_bloom') {
      for (let dz = -ri; dz <= ri; dz++) {
        for (let dx = -ri; dx <= ri; dx++) {
          if (dx * dx + dz * dz > ri * ri) continue;
          const tx = wx + dx;
          const tz = wz + dz;
          for (let ty = Math.min(bounds.maxY - 1, wy + 2); ty >= Math.max(bounds.minY + 1, wy - 2); ty--) {
            const id = world.getVoxel(tx, ty, tz);
            const above = world.getVoxel(tx, ty + 1, tz);
            if (
              (id === VoxelId.Dirt || id === VoxelId.Sand || id === VoxelId.DryGrass || id === VoxelId.Grass) &&
              above === VoxelId.Air
            ) {
              world.setVoxelFromSimulation(tx, ty, tz, VoxelId.Grass);
              if ((Math.abs(tx * 17 + tz * 31) % 5) === 0) {
                world.setVoxelFromSimulation(tx, ty + 1, tz, VoxelId.Wildflower);
              }
              break;
            }
          }
        }
      }
    } else if (spellId === 'lightning') {
      for (let dy = -1; dy <= 0; dy++) {
        const ty = wy + dy;
        if (ty <= bounds.minY) continue;
        const id = world.getVoxel(wx, ty, wz);
        if (id === VoxelId.Stone || id === VoxelId.Grass || id === VoxelId.Dirt || id === VoxelId.Sand) {
          world.setVoxelFromSimulation(wx, ty, wz, VoxelId.DarkStone);
        }
      }
    } else if (spellId === 'meteor') {
      const cr = 3;
      for (let dy = -cr; dy <= cr; dy++) {
        for (let dz = -cr; dz <= cr; dz++) {
          for (let dx = -cr; dx <= cr; dx++) {
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq > cr * cr + 1) continue;
            const tx = wx + dx;
            const ty = wy + dy;
            const tz = wz + dz;
            if (ty <= bounds.minY || ty > bounds.maxY) continue;
            const id = world.getVoxel(tx, ty, tz);
            if (id === undefined || id === VoxelId.Bedrock) continue;

            if (distSq <= 2) {
              world.setVoxelFromSimulation(tx, ty, tz, dy <= 0 ? VoxelId.Lava : VoxelId.Air);
            } else if (dy <= -2) {
              world.setVoxelFromSimulation(
                tx,
                ty,
                tz,
                (Math.abs(tx + tz) % 4 === 0) ? VoxelId.IronOre : VoxelId.DarkStone,
              );
            } else {
              world.setVoxelFromSimulation(tx, ty, tz, VoxelId.Air);
            }
          }
        }
      }
    } else if (spellId === 'summon_golem') {
      spawnEntity('golem', ix, iy + 0.5, iz, {
        factionId,
        role: 'guardian',
      });
    }
  }

  serialize(): SerializedSpellState {
    return {
      nextId: this.nextId,
      projectiles: this.projectiles.map((p) => ({ ...p })),
      bursts: this.bursts.map((b) => ({ ...b })),
      lightningBolts: this.lightningBolts.map((l) => ({ ...l })),
      waypoints: this.waypoints.map((w) => ({ ...w })),
    };
  }

  deserialize(snapshot: SerializedSpellState): void {
    this.clear();
    this.nextId = Math.max(1, Math.floor(snapshot.nextId || 1));
    for (const p of snapshot.projectiles ?? []) this.projectiles.push({ ...p });
    for (const b of snapshot.bursts ?? []) this.bursts.push({ ...b });
    for (const l of snapshot.lightningBolts ?? []) this.lightningBolts.push({ ...l });
    for (const w of snapshot.waypoints ?? []) this.waypoints.push({ ...w });
  }
}
