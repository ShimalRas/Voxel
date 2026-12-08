import type { EntityKind, EntityRole, EntityStatSheet, EntityTrait, WorldEntity } from '../../types/entity';
import { ENTITY_SPECIES } from './EntitySpecies';

const NAME_POOLS: Record<EntityKind, { first: string[]; epithet: string[] }> = {
  dragonoid: {
    first: ['Vaelor', 'Syrath', 'Kaelith', 'Draven', 'Ignar', 'Zephira', 'Aurex', 'Vyrmis', 'Thalox', 'Rhaegar'],
    epithet: ['Emberclaw', 'Wyrmscale', 'Ashwing', 'Cinderhorn', 'Flameheart', 'Obsidian', 'Skyrend', 'Pyrestone'],
  },
  human: {
    first: ['Aldric', 'Rowan', 'Elena', 'Garrick', 'Mira', 'Cedric', 'Lyra', 'Toren'],
    epithet: ['Vance', 'thorne', 'brook', 'crest', 'ward', 'miller', 'hart', 'shaw'],
  },
  elf: {
    first: ['Aelar', 'Sylphi', 'Theren', 'Lia', 'Faelar', 'Naivara', 'Galen', 'Elenna'],
    epithet: ['Starleaf', 'Windwhisper', 'Moonbrook', 'Dawnbough', 'Silverdew', 'Oakshade'],
  },
  orc: {
    first: ['Grom', 'Thok', 'Krag', 'Vorka', 'Mok', 'Shautha', 'Drogath', 'Ruk'],
    epithet: ['Ironjaw', 'Ashblade', 'Skullcleaver', 'Bloodstone', 'Wartusk', 'Grimfist'],
  },
  dwarf: {
    first: ['Thorin', 'Bardin', 'Dagna', 'Brokk', 'Kili', 'Helga', 'Durin', 'Orsik'],
    epithet: ['Stonehelm', 'Deepforge', 'Ironfoot', 'Goldpick', 'Hammerpeak', 'Graniteshield'],
  },
  golem: {
    first: ['Bastion', 'Aegis', 'Monolith', 'Runecore', 'Titan', 'Ward'],
    epithet: ['I', 'II', 'III', 'IV', 'V', 'Prime'],
  },
  fire_dragon: {
    first: ['Ignis', 'Pyrax', 'Cindermaw', 'Balerion', 'Scorch', 'Vermithor'],
    epithet: ['the Blazing', 'Ash-Lord', 'Emberwing', 'Magma-Born'],
  },
  frost_dragon: {
    first: ['Glacius', 'Rimewing', 'Boreal', 'Veyra', 'Cryoth', 'Hoarfrost'],
    epithet: ['the Glacial', 'Snowfury', 'Winterbreath', 'Frostcrown'],
  },
  crystal_dragon: {
    first: ['Aetherion', 'Prismax', 'Celestria', 'Quartzis', 'Lumina', 'Saphira'],
    epithet: ['the Astral', 'Stormscale', 'Arcane-Heart', 'Prismwing'],
  },
  explorer: {
    first: ['Arthur', 'Lin', 'Kael', 'Nora', 'Soren', 'Tessa'],
    epithet: ['Pathfinder', 'Trailblazer', 'Strider', 'Compass'],
  },
  deer: {
    first: ['Bramble', 'Hart', 'Fern', 'Thicket', 'Moss'],
    epithet: ['Stag'],
  },
  sheep: {
    first: ['Woolly', 'Clover', 'Pebble', 'Daisy', 'Pip'],
    epithet: ['Flock'],
  },
  wolf: {
    first: ['Shadow', 'Fang', 'Fenrir', 'Timber', 'Ash'],
    epithet: ['Runner'],
  },
  crab: {
    first: ['Pinch', 'Coral', 'Scuttle', 'Shell'],
    epithet: ['Claw'],
  },
  bird: {
    first: ['Talon', 'Gust', 'Kestrel', 'Plume'],
    epithet: ['Hawk'],
  },
  wisp: {
    first: ['Glimmer', 'Spark', 'Lumen', 'Wisp'],
    epithet: ['Sprite'],
  },
};

const TRAIT_LIST: EntityTrait[] = [
  'brave',
  'cautious',
  'industrious',
  'fierce',
  'scholarly',
  'loyal',
  'nomadic',
];

export function pickEntityTrait(kind: EntityKind, rng: () => number): EntityTrait {
  const r = rng();
  if (kind === 'dragonoid' || kind === 'fire_dragon' || kind === 'frost_dragon' || kind === 'crystal_dragon') {
    if (r < 0.35) return 'fierce';
    if (r < 0.65) return 'brave';
    if (r < 0.85) return 'loyal';
    return 'scholarly';
  }
  if (kind === 'dwarf') {
    if (r < 0.4) return 'industrious';
    if (r < 0.7) return 'loyal';
  }
  if (kind === 'elf') {
    if (r < 0.4) return 'scholarly';
    if (r < 0.7) return 'cautious';
  }
  if (kind === 'orc') {
    if (r < 0.45) return 'fierce';
    if (r < 0.75) return 'brave';
  }
  return TRAIT_LIST[Math.floor(rng() * TRAIT_LIST.length) % TRAIT_LIST.length];
}

export function generateEntityName(kind: EntityKind, idNum: number, rng: () => number): string {
  const pool = NAME_POOLS[kind];
  const first = pool.first[Math.floor(rng() * pool.first.length) % pool.first.length];
  const epithet = pool.epithet[Math.floor(rng() * pool.epithet.length) % pool.epithet.length];
  if (ENTITY_SPECIES[kind].diet === 'sentient' || ENTITY_SPECIES[kind].diet === 'mythic' || kind === 'explorer') {
    return `${first} ${epithet}`;
  }
  return `${first} #${idNum}`;
}

export function createInitialStatSheet(
  kind: EntityKind,
  role: EntityRole,
  trait: EntityTrait,
  rng: () => number,
): EntityStatSheet {
  const sp = ENTITY_SPECIES[kind];
  const jitter = () => Math.round((rng() - 0.5) * 2); // -1..+1 natural variation

  let strength = 8;
  let agility = 8;
  let vitality = 8;
  let intelligence = 6;
  let spirit = 6;
  let defense = 4;
  let magicPower = Math.round(sp.maxMana * 0.14);
  let magicResist = 4;
  let critChance = 0.08;
  let workSpeed = 1.0;
  let fireResistance = 0.0;

  if (kind === 'dragonoid') {
    strength = 18;
    agility = 14;
    vitality = 19;
    intelligence = 15;
    spirit = 16;
    defense = 26;
    magicPower = 24;
    magicResist = 22;
    critChance = 0.2;
    workSpeed = 1.25;
    fireResistance = 0.75;
  } else if (kind === 'fire_dragon' || kind === 'frost_dragon' || kind === 'crystal_dragon') {
    strength = 24;
    agility = 16;
    vitality = 28;
    intelligence = 18;
    spirit = 20;
    defense = 32;
    magicPower = 38;
    magicResist = 30;
    critChance = 0.22;
    workSpeed = 1.0;
    fireResistance = kind === 'fire_dragon' ? 0.92 : 0.45;
  } else if (kind === 'golem') {
    strength = 17;
    agility = 5;
    vitality = 22;
    intelligence = 4;
    spirit = 8;
    defense = 28;
    magicResist = 16;
    critChance = 0.1;
    fireResistance = 0.55;
  } else if (kind === 'orc') {
    strength = 14;
    agility = 9;
    vitality = 14;
    intelligence = 7;
    spirit = 7;
    defense = 14;
    critChance = 0.14;
  } else if (kind === 'dwarf') {
    strength = 13;
    agility = 7;
    vitality = 15;
    intelligence = 10;
    spirit = 11;
    defense = 18;
    magicResist = 12;
    workSpeed = 1.25;
    fireResistance = 0.2;
  } else if (kind === 'elf') {
    strength = 9;
    agility = 15;
    vitality = 9;
    intelligence = 14;
    spirit = 14;
    defense = 10;
    magicPower = 20;
    magicResist = 14;
    critChance = 0.16;
  } else if (kind === 'human') {
    strength = 11;
    agility = 11;
    vitality = 11;
    intelligence = 11;
    spirit = 10;
    defense = 12;
    critChance = 0.11;
    workSpeed = 1.1;
  }

  // Role adjustments
  if (role === 'guard' || role === 'guardian') {
    strength += 3;
    vitality += 2;
    defense += 6;
    critChance += 0.04;
  } else if (role === 'mage') {
    intelligence += 4;
    spirit += 4;
    magicPower += 10;
    magicResist += 6;
  } else if (role === 'worker') {
    vitality += 1;
    workSpeed += 0.25;
  }

  // Trait personality modifiers
  if (trait === 'brave') {
    critChance += 0.06;
    strength += 2;
  } else if (trait === 'fierce') {
    strength += 3;
  } else if (trait === 'cautious') {
    defense += 5;
    agility += 2;
  } else if (trait === 'industrious') {
    workSpeed += 0.3;
    vitality += 2;
  } else if (trait === 'scholarly') {
    intelligence += 3;
    magicPower += 6;
  } else if (trait === 'loyal') {
    vitality += 2;
    defense += 3;
  } else if (trait === 'nomadic') {
    agility += 3;
  }

  strength = Math.max(1, strength + jitter());
  agility = Math.max(1, agility + jitter());
  vitality = Math.max(1, vitality + jitter());
  intelligence = Math.max(1, intelligence + jitter());
  spirit = Math.max(1, spirit + jitter());

  const attackPower = Math.max(
    0,
    Math.round(sp.attackDamage + (strength - 10) * 1.1 + (trait === 'fierce' ? 4 : 0)),
  );
  const moveSpeed = Number((sp.baseSpeed * (1 + Math.max(-0.08, (agility - 10) * 0.01))).toFixed(2));

  return {
    strength,
    agility,
    vitality,
    intelligence,
    spirit,
    attackPower,
    defense,
    magicPower,
    magicResist,
    critChance: Math.min(0.65, Number(critChance.toFixed(2))),
    moveSpeed,
    workSpeed: Number(workSpeed.toFixed(2)),
    fireResistance,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    blocksBuilt: 0,
    resourcesGathered: 0,
    spellsCast: 0,
    ageSeconds: 0,
  };
}

/**
 * Awards XP and triggers stat growth on level-up (up to Lv.20).
 */
export function grantEntityXp(entity: WorldEntity, amount: number): boolean {
  if (entity.dead || amount <= 0 || entity.level >= 20) return false;
  entity.xp += amount;
  let leveled = false;

  while (entity.xp >= entity.nextLevelXp && entity.level < 20) {
    entity.xp -= entity.nextLevelXp;
    entity.level++;
    entity.nextLevelXp = Math.round(entity.nextLevelXp * 1.45);
    leveled = true;

    const isDraconic = entity.kind === 'dragonoid' || entity.role === 'dragon';
    const hpBoost = isDraconic ? 24 : 14;
    entity.maxHp += hpBoost;
    entity.hp = Math.min(entity.maxHp, entity.hp + Math.round(hpBoost * 1.5));
    entity.stats.strength += isDraconic ? 2 : 1;
    entity.stats.vitality += isDraconic ? 2 : 1;
    entity.stats.attackPower += isDraconic ? 5 : 3;
    entity.stats.defense += isDraconic ? 3 : 2;
    if (entity.maxMana > 0) {
      entity.maxMana += 12;
      entity.mana = Math.min(entity.maxMana, entity.mana + 12);
      entity.stats.magicPower += 3;
    }
  }

  return leveled;
}

/**
 * Hydrates missing personal stat-sheet fields when loading legacy or partial saves.
 */
export function hydrateEntityStats(
  raw: Partial<WorldEntity> & Pick<WorldEntity, 'id' | 'kind' | 'role'>,
  rng: () => number = () => 0.5,
): Pick<
  WorldEntity,
  'name' | 'level' | 'xp' | 'nextLevelXp' | 'trait' | 'stats' | 'activityDetail' | 'commandCooldown'
> {
  const trait = raw.trait ?? pickEntityTrait(raw.kind, rng);
  const fallbackStats = createInitialStatSheet(raw.kind, raw.role, trait, rng);
  return {
    name: raw.name && raw.name.trim().length > 0 ? raw.name : generateEntityName(raw.kind, 1, rng),
    level: typeof raw.level === 'number' && raw.level >= 1 ? raw.level : 1,
    xp: typeof raw.xp === 'number' && raw.xp >= 0 ? raw.xp : 0,
    nextLevelXp: typeof raw.nextLevelXp === 'number' && raw.nextLevelXp >= 20 ? raw.nextLevelXp : 100,
    trait,
    stats: raw.stats ? { ...fallbackStats, ...raw.stats } : fallbackStats,
    activityDetail: raw.activityDetail ?? 'Active',
    commandCooldown: typeof raw.commandCooldown === 'number' ? raw.commandCooldown : 0,
  };
}
