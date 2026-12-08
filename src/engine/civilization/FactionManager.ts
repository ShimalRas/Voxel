import type {
  DiplomaticStatus,
  Faction,
  RaceId,
  ResourceStockpile,
} from '../../types/civilization';
import { RACE_DEFINITIONS } from './RaceDefinitions';

export interface SerializedFactionState {
  nextFactionNum: number;
  factions: Faction[];
}

const DEFAULT_FACTION_NAMES: Record<RaceId, string[]> = {
  human: ['Kingdom of Aurelia', 'Silvercrest Realm', 'Sunhaven Crown'],
  elf: ['Sylvan Covenant', 'Lothloria Canopy', 'Starleaf Enclave'],
  orc: ['Ironjaw Horde', 'Ashblade Warband', 'Bloodstone Clan'],
  dwarf: ['Granitehold Guild', 'Deepforge Bastion', 'Hammerpeak Hold'],
  dragonoid: ['Draconis Dominion', 'Emberclaw Dynasty', 'Wyrmspire Covenant'],
};

const RESOURCE_KEYS: ReadonlyArray<keyof ResourceStockpile> = ['wood', 'stone', 'ore', 'crystal'];

function emptyStockpile(): ResourceStockpile {
  return { wood: 0, stone: 0, ore: 0, crystal: 0 };
}

/**
 * Manages sentient factions, stockpiles (including reserved construction materials),
 * pairwise diplomatic relations (allied / neutral / hostile), and snapshot serialization.
 */
export class FactionManager {
  private readonly factions = new Map<string, Faction>();
  private nextFactionNum = 1;

  clear(): void {
    this.factions.clear();
    this.nextFactionNum = 1;
  }

  createFaction(race: RaceId, customName?: string): Faction {
    const existingSameRace = this.getAll().filter((f) => f.race === race).length;
    const names = DEFAULT_FACTION_NAMES[race];
    const name = customName ?? names[existingSameRace % names.length];
    const id = `faction-${race}-${this.nextFactionNum++}`;

    const raceDef = RACE_DEFINITIONS[race];
    const faction: Faction = {
      id,
      name,
      race,
      bannerColor: raceDef.bannerColor,
      stockpile: {
        wood: 20,
        stone: 16,
        ore: 4,
        crystal: 2,
      },
      reserved: emptyStockpile(),
      relations: {},
    };

    for (const other of this.factions.values()) {
      const status = this.defaultDiplomacyBetween(race, other.race);
      faction.relations[other.id] = status;
      other.relations[faction.id] = status;
    }

    this.factions.set(id, faction);
    return faction;
  }

  getOrCreateRaceFaction(race: RaceId): Faction {
    for (const f of this.factions.values()) {
      if (f.race === race) return f;
    }
    return this.createFaction(race);
  }

  private defaultDiplomacyBetween(a: RaceId, b: RaceId): DiplomaticStatus {
    if (a === b) return 'allied';
    if (a === 'orc' || b === 'orc') return 'hostile';
    if ((a === 'human' && b === 'dwarf') || (a === 'dwarf' && b === 'human')) return 'allied';
    if ((a === 'elf' && b === 'human') || (a === 'human' && b === 'elf')) return 'neutral';
    return 'neutral';
  }

  get(id: string): Faction | undefined {
    return this.factions.get(id);
  }

  getAll(): Faction[] {
    return Array.from(this.factions.values());
  }

  getCount(): number {
    return this.factions.size;
  }

  getRelation(factionA: string | null, factionB: string | null): DiplomaticStatus {
    if (!factionA || !factionB) return 'neutral';
    if (factionA === factionB) return 'allied';
    const fa = this.factions.get(factionA);
    return fa?.relations[factionB] ?? 'neutral';
  }

  setRelation(factionA: string, factionB: string, status: DiplomaticStatus): void {
    if (factionA === factionB) return;
    const fa = this.factions.get(factionA);
    const fb = this.factions.get(factionB);
    if (fa) fa.relations[factionB] = status;
    if (fb) fb.relations[factionA] = status;
  }

  areHostile(factionA: string | null, factionB: string | null): boolean {
    if (!factionA || !factionB || factionA === factionB) return false;
    return this.getRelation(factionA, factionB) === 'hostile';
  }

  areAllied(factionA: string | null, factionB: string | null): boolean {
    if (!factionA || !factionB) return false;
    if (factionA === factionB) return true;
    return this.getRelation(factionA, factionB) === 'allied';
  }

  getAvailableStockpile(factionId: string): ResourceStockpile {
    const f = this.factions.get(factionId);
    if (!f) return emptyStockpile();
    return {
      wood: Math.max(0, f.stockpile.wood - f.reserved.wood),
      stone: Math.max(0, f.stockpile.stone - f.reserved.stone),
      ore: Math.max(0, f.stockpile.ore - f.reserved.ore),
      crystal: Math.max(0, f.stockpile.crystal - f.reserved.crystal),
    };
  }

  hasAvailableResources(factionId: string, cost: Partial<ResourceStockpile>): boolean {
    const f = this.factions.get(factionId);
    if (!f) return false;
    for (const k of RESOURCE_KEYS) {
      const needed = cost[k] ?? 0;
      if (needed <= 0) continue;
      if (f.stockpile[k] - f.reserved[k] < needed) return false;
    }
    return true;
  }

  addResource(
    factionId: string,
    kind: keyof ResourceStockpile,
    amount: number,
  ): void {
    const f = this.factions.get(factionId);
    if (!f || !Number.isFinite(amount)) return;
    f.stockpile[kind] = Math.max(f.reserved[kind], f.stockpile[kind] + amount);
  }

  /**
   * Immediately consumes unreserved resources if all requested amounts are available.
   */
  consumeResources(
    factionId: string,
    cost: Partial<ResourceStockpile>,
  ): boolean {
    const f = this.factions.get(factionId);
    if (!f || !this.hasAvailableResources(factionId, cost)) return false;
    for (const k of RESOURCE_KEYS) {
      const v = cost[k] ?? 0;
      if (v > 0) {
        f.stockpile[k] = Math.max(f.reserved[k], f.stockpile[k] - v);
      }
    }
    return true;
  }

  /**
   * Atomically reserves materials for a validated construction job without destroying
   * them upfront; prevents double-spending while preserving refundability on cancellation.
   */
  reserveResources(
    factionId: string,
    cost: Partial<ResourceStockpile>,
  ): boolean {
    const f = this.factions.get(factionId);
    if (!f || !this.hasAvailableResources(factionId, cost)) return false;
    for (const k of RESOURCE_KEYS) {
      const v = cost[k] ?? 0;
      if (v > 0) {
        f.reserved[k] += v;
      }
    }
    return true;
  }

  /**
   * Consumes previously reserved materials as construction progresses or completes.
   */
  consumeReservedResources(
    factionId: string,
    cost: Partial<ResourceStockpile>,
  ): void {
    const f = this.factions.get(factionId);
    if (!f) return;
    for (const k of RESOURCE_KEYS) {
      const v = Math.max(0, cost[k] ?? 0);
      if (v === 0) continue;
      const take = Math.min(v, f.reserved[k], f.stockpile[k]);
      f.reserved[k] = Math.max(0, f.reserved[k] - take);
      f.stockpile[k] = Math.max(0, f.stockpile[k] - take);
    }
  }

  /**
   * Releases unused reservations back into available stockpile (e.g. cancelled building).
   */
  releaseReservedResources(
    factionId: string,
    cost: Partial<ResourceStockpile>,
  ): void {
    const f = this.factions.get(factionId);
    if (!f) return;
    for (const k of RESOURCE_KEYS) {
      const v = Math.max(0, cost[k] ?? 0);
      if (v > 0) {
        f.reserved[k] = Math.max(0, f.reserved[k] - v);
      }
    }
  }

  serialize(): SerializedFactionState {
    return {
      nextFactionNum: this.nextFactionNum,
      factions: this.getAll().map((f) => ({
        id: f.id,
        name: f.name,
        race: f.race,
        bannerColor: f.bannerColor,
        stockpile: { ...f.stockpile },
        reserved: { ...f.reserved },
        relations: { ...f.relations },
      })),
    };
  }

  deserialize(snapshot: SerializedFactionState): void {
    this.clear();
    this.nextFactionNum = Math.max(1, Math.floor(snapshot.nextFactionNum || 1));
    for (const raw of snapshot.factions ?? []) {
      const faction: Faction = {
        id: raw.id,
        name: raw.name,
        race: raw.race,
        bannerColor: raw.bannerColor,
        stockpile: { ...emptyStockpile(), ...(raw.stockpile ?? {}) },
        reserved: { ...emptyStockpile(), ...(raw.reserved ?? {}) },
        relations: { ...(raw.relations ?? {}) },
      };
      this.factions.set(faction.id, faction);
    }
  }
}
