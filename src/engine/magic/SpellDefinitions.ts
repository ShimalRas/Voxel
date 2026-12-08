import type { GodPowerId, SpellDefinition, SpellId } from '../../types/magic';

export const SPELL_DEFINITIONS: Record<SpellId, SpellDefinition> = {
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    manaCost: 22,
    cooldown: 2.2,
    radius: 2.8,
    damage: 42,
    color: '#ff6b1a',
    speed: 18,
    description: 'Launches an explosive fireball that damages enemies, melts ice, and ignites lava.',
  },
  frost_nova: {
    id: 'frost_nova',
    name: 'Frost Nova',
    manaCost: 24,
    cooldown: 2.6,
    radius: 4.0,
    damage: 34,
    color: '#5eead4',
    speed: 16,
    description: 'Freezes water into ice, dusts terrain with snow, and chills hostile targets.',
  },
  nature_bloom: {
    id: 'nature_bloom',
    name: 'Nature Bloom',
    manaCost: 26,
    cooldown: 3.4,
    radius: 4.5,
    damage: 0,
    color: '#4ade80',
    speed: 14,
    description: 'Blooms grass, wildflowers, and blossom trees while healing friendly units.',
  },
  heal_wave: {
    id: 'heal_wave',
    name: 'Healing Wave',
    manaCost: 20,
    cooldown: 2.4,
    radius: 6.0,
    damage: 0,
    color: '#a7f3d0',
    speed: 15,
    description: 'Restores health to injured allies within radius.',
  },
  lightning: {
    id: 'lightning',
    name: 'Sky Lightning',
    manaCost: 30,
    cooldown: 2.8,
    radius: 2.4,
    damage: 64,
    color: '#c084fc',
    speed: 0,
    description: 'Instant sky bolt dealing heavy damage and scorching impact stone to dark stone.',
  },
  meteor: {
    id: 'meteor',
    name: 'Meteor Strike',
    manaCost: 65,
    cooldown: 6.0,
    radius: 4.2,
    damage: 110,
    color: '#fb923c',
    speed: 22,
    description: 'Hurls a molten meteor that carves a crater with iron ore and flowing lava.',
  },
  summon_golem: {
    id: 'summon_golem',
    name: 'Summon Rune Golem',
    manaCost: 50,
    cooldown: 8.0,
    radius: 2.0,
    damage: 0,
    color: '#2de2d6',
    speed: 0,
    description: 'Conjures a loyal Rune Golem guardian at the target position.',
  },
};

export interface GodPowerMeta {
  id: GodPowerId;
  label: string;
  category: 'terrain' | 'miracle' | 'civilization' | 'mythic';
  color: string;
  description: string;
}

export const GOD_POWER_LIST: GodPowerMeta[] = [
  { id: 'raise_terrain', label: 'Raise Hill', category: 'terrain', color: '#4ade80', description: 'Raises a smooth grass & stone mound.' },
  { id: 'lower_terrain', label: 'Carve Basin', category: 'terrain', color: '#94a3b8', description: 'Carves a smooth crater basin.' },
  { id: 'oasis_bloom', label: 'Oasis Bloom', category: 'miracle', color: '#22d3ee', description: 'Creates a spring, lush grass, trees & wildflowers.' },
  { id: 'flood_spring', label: 'Water Geyser', category: 'terrain', color: '#38bdf8', description: 'Places flowing water sources.' },
  { id: 'lava_eruption', label: 'Volcanic Vent', category: 'terrain', color: '#f97316', description: 'Erupts magma & dark stone.' },
  { id: 'meteor', label: 'Meteor', category: 'miracle', color: '#ef4444', description: 'Calls down a devastating molten meteor.' },
  { id: 'lightning', label: 'Lightning', category: 'miracle', color: '#c084fc', description: 'Strikes target point with a sky bolt.' },
  { id: 'bless_all', label: 'Divine Bless', category: 'miracle', color: '#fde047', description: 'Fully heals & restores mana to nearby creatures.' },
  { id: 'smite', label: 'Smite', category: 'miracle', color: '#f43f5e', description: 'Instantly destroys enemies in target radius.' },
  { id: 'found_human', label: 'Found Human', category: 'civilization', color: '#3b82f6', description: 'Founds a Human town with workers, guard & mage.' },
  { id: 'found_elf', label: 'Found Elf', category: 'civilization', color: '#10b981', description: 'Founds an Elven grove settlement.' },
  { id: 'found_orc', label: 'Found Orc', category: 'civilization', color: '#ef4444', description: 'Founds an Orc war camp.' },
  { id: 'found_dwarf', label: 'Found Dwarf', category: 'civilization', color: '#f59e0b', description: 'Founds a Dwarven mountain hold.' },
  { id: 'found_dragonoid', label: 'Found Dragonoid', category: 'civilization', color: '#c026d3', description: 'Founds a Dragonoid citadel with a bonded guardian Dragon.' },
  { id: 'spawn_fire_dragon', label: 'Fire Dragon', category: 'mythic', color: '#dc2626', description: 'Summons a Fire Dragon.' },
  { id: 'spawn_frost_dragon', label: 'Frost Dragon', category: 'mythic', color: '#38bdf8', description: 'Summons a Frost Dragon.' },
  { id: 'spawn_crystal_dragon', label: 'Crystal Dragon', category: 'mythic', color: '#14b8a6', description: 'Summons a Crystal Dragon.' },
];
