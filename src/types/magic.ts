export type SpellId =
  | 'fireball'
  | 'frost_nova'
  | 'nature_bloom'
  | 'heal_wave'
  | 'lightning'
  | 'meteor'
  | 'summon_golem';

export type GodPowerId =
  | 'raise_terrain'
  | 'lower_terrain'
  | 'oasis_bloom'
  | 'flood_spring'
  | 'lava_eruption'
  | 'meteor'
  | 'lightning'
  | 'bless_all'
  | 'smite'
  | 'found_human'
  | 'found_elf'
  | 'found_orc'
  | 'found_dwarf'
  | 'found_dragonoid'
  | 'spawn_fire_dragon'
  | 'spawn_frost_dragon'
  | 'spawn_crystal_dragon';

export interface SpellDefinition {
  id: SpellId;
  name: string;
  manaCost: number;
  cooldown: number;
  radius: number;
  damage: number;
  color: string;
  speed: number;
  description: string;
}

export interface MagicProjectile {
  id: string;
  spellId: SpellId;
  casterId: string | null;
  factionId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  color: string;
  radius: number;
  ttl: number;
}

export interface SpellEffectBurst {
  id: string;
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  color: string;
  age: number;
  duration: number;
}

export interface LightningBeam {
  id: string;
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  duration: number;
}

export interface WaypointMarker {
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  duration: number;
}
