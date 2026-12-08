import type { BiomeId } from './biome';

export type EntityKind =
  | 'deer'
  | 'sheep'
  | 'wolf'
  | 'crab'
  | 'bird'
  | 'wisp'
  | 'explorer'
  | 'human'
  | 'elf'
  | 'orc'
  | 'dwarf'
  | 'dragonoid'
  | 'golem'
  | 'fire_dragon'
  | 'frost_dragon'
  | 'crystal_dragon';

export type EntityRole =
  | 'wildlife'
  | 'worker'
  | 'guard'
  | 'mage'
  | 'dragon'
  | 'guardian';

export type EntityStance = 'aggressive' | 'defensive' | 'passive';

export type EntityTrait =
  | 'brave'
  | 'cautious'
  | 'industrious'
  | 'fierce'
  | 'scholarly'
  | 'loyal'
  | 'nomadic';

export type DamageType =
  | 'physical'
  | 'fire'
  | 'frost'
  | 'lightning'
  | 'nature'
  | 'fall'
  | 'lava'
  | 'drown';

export interface EntityStatSheet {
  strength: number;
  agility: number;
  vitality: number;
  intelligence: number;
  spirit: number;
  attackPower: number;
  defense: number;
  magicPower: number;
  magicResist: number;
  critChance: number;
  moveSpeed: number;
  workSpeed: number;
  fireResistance: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  blocksBuilt: number;
  resourcesGathered: number;
  spellsCast: number;
  ageSeconds: number;
}

export interface DamagePopup {
  id: string;
  x: number;
  y: number;
  z: number;
  amount: number;
  isCrit: boolean;
  isHeal: boolean;
  damageType: DamageType;
  age: number;
  duration: number;
}

export type EntityBehaviorState =
  | 'idle'
  | 'wander'
  | 'graze'
  | 'flock'
  | 'flee'
  | 'hunt'
  | 'scuttle'
  | 'soar'
  | 'perch'
  | 'orbit'
  | 'swim'
  | 'rest'
  | 'gather'
  | 'haul'
  | 'build'
  | 'cast'
  | 'patrol'
  | 'rally'
  | 'retreat'
  | 'socialize'
  | 'train'
  | 'roost'
  | 'dive'
  | 'breath'
  | 'march'
  | 'dead';

export type EntityOrder =
  | { type: 'move'; x: number; y: number; z: number }
  | { type: 'attack'; targetId: string }
  | { type: 'gather'; x: number; y: number; z: number }
  | { type: 'build'; settlementId: string; jobId?: string }
  | { type: 'patrol'; ax: number; az: number; bx: number; bz: number; leg: 'a' | 'b' };

export type SimulationLodTier = 'active' | 'coarse' | 'dormant';

export interface EntitySpeciesDefinition {
  kind: EntityKind;
  name: string;
  diet: 'herbivore' | 'carnivore' | 'omnivore' | 'aerial' | 'ethereal' | 'pioneer' | 'sentient' | 'mythic';
  maxHp: number;
  maxMana: number;
  attackDamage: number;
  baseSpeed: number;
  visionRange: number;
  preferredBiomes: BiomeId[];
  primaryColor: string;
  accentColor: string;
  scale: number;
  behaviorSummary: string;
}

export interface WorldEntity {
  id: string;
  name: string;
  kind: EntityKind;
  role: EntityRole;
  factionId: string | null;
  settlementId: string | null;
  stance: EntityStance;
  order: EntityOrder | null;
  level: number;
  xp: number;
  nextLevelXp: number;
  trait: EntityTrait;
  stats: EntityStatSheet;
  activityDetail: string;
  commandCooldown: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  state: EntityBehaviorState;
  stateTimer: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  energy: number;
  breath: number;
  grounded: boolean;
  fallStartY: number;
  hurtTimer: number;
  attackCooldown: number;
  spellCooldown: number;
  dead: boolean;
  deathTimer: number;
  animPhase: number;
  targetEntityId: string | null;
  carryResource: { kind: 'wood' | 'stone' | 'ore' | 'crystal'; amount: number } | null;
  homeX: number;
  homeZ: number;
  lodTier: SimulationLodTier;
}
