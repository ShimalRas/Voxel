import type { BiomeId } from '../../types/biome';
import type { EntityKind, EntityRole, EntityStance, WorldEntity } from '../../types/entity';
import type { WorldBounds } from '../../types/world';
import type { ColumnDiagnosticInfo } from '../generation/WorldGenerator';
import { hashSeed, SeededRng } from '../generation/noise/PRNG';
import { updateBirdBehavior } from './behaviors/BirdBehavior';
import type { EntityBehaviorFn, EntityEnvironment } from './behaviors/BehaviorUtils';
import { updateCitizenBehavior } from './behaviors/CitizenBehavior';
import { updateCrabBehavior } from './behaviors/CrabBehavior';
import { updateDeerBehavior } from './behaviors/DeerBehavior';
import { updateDragonBehavior } from './behaviors/DragonBehavior';
import { updateExplorerBehavior } from './behaviors/ExplorerBehavior';
import { updateSheepBehavior } from './behaviors/SheepBehavior';
import { updateWispBehavior } from './behaviors/WispBehavior';
import { updateWolfBehavior } from './behaviors/WolfBehavior';
import { ENTITY_SPECIES } from './EntitySpecies';
import { createInitialStatSheet, generateEntityName, hydrateEntityStats, pickEntityTrait } from './EntityStats';
import { EntityRegistry } from './EntitySystem';

const BEHAVIOR_REGISTRY: Record<EntityKind, EntityBehaviorFn> = {
  deer: updateDeerBehavior,
  sheep: updateSheepBehavior,
  wolf: updateWolfBehavior,
  crab: updateCrabBehavior,
  bird: updateBirdBehavior,
  wisp: updateWispBehavior,
  explorer: updateExplorerBehavior,
  human: updateCitizenBehavior,
  elf: updateCitizenBehavior,
  orc: updateCitizenBehavior,
  dwarf: updateCitizenBehavior,
  dragonoid: updateCitizenBehavior,
  golem: updateCitizenBehavior,
  fire_dragon: updateDragonBehavior,
  frost_dragon: updateDragonBehavior,
  crystal_dragon: updateDragonBehavior,
};

export const MAX_ACTIVE_ENTITIES = 120;

export interface SpawnEntityOptions {
  factionId?: string | null;
  settlementId?: string | null;
  role?: EntityRole;
  stance?: EntityStance;
}

export interface SerializedSpawnState {
  seed: string;
  rngState: number;
  nextId: number;
  entities: WorldEntity[];
}

/**
 * Coordinates wildlife & sentient race spawning, dragons, fixed-timestep AI updates,
 * mortality & death cleanup, and state serialization.
 */
export class SpawnManager {
  readonly registry = new EntityRegistry();
  private seed: string;
  private rng: SeededRng;
  private nextId = 1;

  constructor(seed = 'voxel-spawner') {
    this.seed = seed;
    this.rng = new SeededRng(hashSeed(`${seed}:spawns`));
  }

  reset(seed: string): void {
    this.registry.clear();
    this.nextId = 1;
    this.seed = seed;
    this.rng = new SeededRng(hashSeed(`${seed}:spawns`));
  }

  nextRandom(): number {
    return this.rng.next();
  }

  private inferDefaultRole(kind: EntityKind): EntityRole {
    if (kind === 'fire_dragon' || kind === 'frost_dragon' || kind === 'crystal_dragon') {
      return 'dragon';
    }
    if (kind === 'golem') return 'guardian';
    if (
      kind === 'human' ||
      kind === 'elf' ||
      kind === 'orc' ||
      kind === 'dwarf' ||
      kind === 'dragonoid'
    ) {
      return 'guard';
    }
    return 'wildlife';
  }

  spawnEntity(
    kind: EntityKind,
    x: number,
    y: number,
    z: number,
    yaw?: number,
    opts?: SpawnEntityOptions,
  ): WorldEntity | null {
    if (this.registry.getCount() >= MAX_ACTIVE_ENTITIES) {
      return null;
    }

    const species = ENTITY_SPECIES[kind];
    const idNum = this.nextId++;
    const id = `${kind}-${idNum}`;
    const role = opts?.role ?? this.inferDefaultRole(kind);
    const rngFn = () => this.nextRandom();
    const trait = pickEntityTrait(kind, rngFn);
    const stats = createInitialStatSheet(kind, role, trait, rngFn);
    const name = generateEntityName(kind, idNum, rngFn);

    const initialState =
      kind === 'bird'
        ? 'soar'
        : kind === 'crab'
          ? 'scuttle'
          : kind === 'wisp'
            ? 'orbit'
            : role === 'dragon'
              ? 'patrol'
              : 'wander';

    const entity: WorldEntity = {
      id,
      name,
      kind,
      role,
      factionId: opts?.factionId ?? null,
      settlementId: opts?.settlementId ?? null,
      stance: opts?.stance ?? 'aggressive',
      order: null,
      level: 1,
      xp: 0,
      nextLevelXp: 100,
      trait,
      stats,
      activityDetail: role === 'dragon' ? 'Soaring above peaks' : 'Exploring nearby terrain',
      commandCooldown: 0,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: yaw ?? this.nextRandom() * Math.PI * 2,
      state: initialState,
      stateTimer: 1.5 + this.nextRandom() * 3.0,
      hp: species.maxHp,
      maxHp: species.maxHp,
      mana: species.maxMana,
      maxMana: species.maxMana,
      energy: 0.7 + this.nextRandom() * 0.3,
      breath: 1,
      grounded: true,
      fallStartY: y,
      hurtTimer: 0,
      attackCooldown: 0,
      spellCooldown: 0,
      dead: false,
      deathTimer: 0,
      animPhase: this.nextRandom() * Math.PI * 2,
      targetEntityId: null,
      carryResource: null,
      homeX: x,
      homeZ: z,
      lodTier: 'active',
    };

    this.registry.register(entity);
    return entity;
  }

  populateBiomeWildlife(
    centerWx: number,
    centerWz: number,
    radius: number,
    targetAddCount: number,
    sampleColumn: (wx: number, wz: number) => ColumnDiagnosticInfo,
    seaLevel: number,
    bounds: WorldBounds,
  ): number {
    let spawned = 0;
    const maxAttempts = targetAddCount * 5;

    for (let attempt = 0; attempt < maxAttempts && spawned < targetAddCount; attempt++) {
      if (this.registry.getCount() >= MAX_ACTIVE_ENTITIES) break;

      const angle = this.nextRandom() * Math.PI * 2;
      const dist = 6 + Math.sqrt(this.nextRandom()) * radius;
      const wx = Math.round(centerWx + Math.cos(angle) * dist);
      const wz = Math.round(centerWz + Math.sin(angle) * dist);

      if (wx < bounds.minX + 4 || wx > bounds.maxX - 4 || wz < bounds.minZ + 4 || wz > bounds.maxZ - 4) {
        continue;
      }

      const col = sampleColumn(wx, wz);
      const kind = this.pickBiomeSpecies(col.biome, col.surfaceY, seaLevel);
      if (!kind) continue;

      const spawnY =
        kind === 'bird'
          ? Math.min(bounds.maxY - 3, Math.max(col.surfaceY, seaLevel) + 10)
          : kind === 'wisp'
            ? Math.min(bounds.maxY - 2, Math.max(col.surfaceY, seaLevel) + 2.5)
            : col.surfaceY + 1;

      if (this.spawnEntity(kind, wx + 0.5, spawnY, wz + 0.5)) {
        spawned++;
      }
    }

    return spawned;
  }

  private pickBiomeSpecies(
    biome: BiomeId,
    surfaceY: number,
    seaLevel: number,
  ): EntityKind | null {
    if (surfaceY < seaLevel) {
      return this.nextRandom() < 0.25 ? 'bird' : null;
    }

    const wildlifeKinds: EntityKind[] = ['deer', 'sheep', 'wolf', 'crab', 'bird', 'wisp'];
    const candidates = wildlifeKinds.filter((k) => ENTITY_SPECIES[k].preferredBiomes.includes(biome));

    if (candidates.length === 0) {
      return 'bird';
    }

    const chosen = candidates[Math.floor(this.nextRandom() * candidates.length)];
    if (chosen === 'wolf' && this.nextRandom() < 0.45 && candidates.includes('deer')) {
      return 'deer';
    }
    return chosen;
  }

  step(dt: number, env: Omit<EntityEnvironment, 'getAllEntities' | 'nextRandom'>): void {
    const all = this.registry.getAll();
    const tickIds = new Set(all.map((entity) => entity.id));
    const fullEnv: EntityEnvironment = {
      ...env,
      getAllEntities: () => all,
      nextRandom: () => this.nextRandom(),
      spawnEntity: (kind, x, y, z, opts) => this.spawnEntity(kind, x, y, z, undefined, opts),
      queryEntities: env.queryEntities ? (x, z, radius) => env.queryEntities!(x, z, radius)
        .filter((entity) => tickIds.has(entity.id)) : undefined,
    };

    for (const entity of all) {
      if (entity.dead) {
        entity.deathTimer -= dt;
        if (entity.deathTimer <= 0) {
          this.registry.unregister(entity.id);
        }
        continue;
      }

      if (entity.hurtTimer > 0) entity.hurtTimer = Math.max(0, entity.hurtTimer - dt);
      if (entity.attackCooldown > 0) entity.attackCooldown = Math.max(0, entity.attackCooldown - dt);
      if (entity.spellCooldown > 0) entity.spellCooldown = Math.max(0, entity.spellCooldown - dt);
      if (entity.commandCooldown > 0) entity.commandCooldown = Math.max(0, entity.commandCooldown - dt);
      entity.stats.ageSeconds += dt;

      const behavior = BEHAVIOR_REGISTRY[entity.kind];
      behavior(entity, dt, fullEnv);
      env.onEntityUpdated?.(entity);
    }
  }

  serialize(): SerializedSpawnState {
    return {
      seed: this.seed,
      rngState: this.rng.getState(),
      nextId: this.nextId,
      entities: this.registry.getAll().map((e) => ({
        ...e,
        stats: { ...e.stats },
        order: e.order ? { ...e.order } : null,
        carryResource: e.carryResource ? { ...e.carryResource } : null,
      })),
    };
  }

  deserialize(snapshot: SerializedSpawnState): void {
    this.registry.clear();
    this.seed = snapshot.seed || this.seed;
    this.rng = new SeededRng(snapshot.rngState ?? hashSeed(`${this.seed}:spawns`));
    this.nextId = Math.max(1, Math.floor(snapshot.nextId || 1));

    for (const raw of snapshot.entities ?? []) {
      // Migration defaults must not consume the restored authoritative random stream.
      const hydrationRng = new SeededRng(hashSeed(`${this.seed}:hydrate:${raw.id}`));
      const hydrated = hydrateEntityStats(raw, () => hydrationRng.next());
      const entity: WorldEntity = {
        ...raw,
        ...hydrated,
        order: raw.order ? { ...raw.order } : null,
        carryResource: raw.carryResource ? { ...raw.carryResource } : null,
      };
      this.registry.register(entity);
    }
  }
}
