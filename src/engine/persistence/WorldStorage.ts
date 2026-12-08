import {
  createDefaultWorldRules,
  ENGINE_VERSION,
  MODULAR_SAVE_FORMAT_VERSION,
  SAVE_FORMAT_VERSION,
  type ExportedWorldFileV2,
  type ExportedWorldFileV3,
  type SavedWorldRecordV2,
  type SavedWorldRecordV3,
  type SavedWorldSummary,
  type WorldSimulationSnapshotV2,
} from '../../types/persistence';
import { SimulationClock } from '../simulation/SimulationClock';
import { defaultVoxelRegistry } from '../voxels/VoxelRegistry';
import type { SerializedChunkEdits } from '../world/VoxelEditStore';
import { validateWorldConfig } from '../world/WorldConfigValidator';

export type { SavedWorldSummary } from '../../types/persistence';

const DB_NAME = 'VoxelWorldEngineDB';
const DB_VERSION = 1;
const STORE_NAME = 'worlds';

export function generateWorldSaveId(worldName: string): string {
  const slug =
    worldName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'world';
  const timePart = Date.now().toString(36);
  const randPart = Math.floor(Math.random() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `${slug}-${timePart}-${randPart}`;
}

export function validateChunkEdits(rawEdits: unknown, chunkSize: number): SerializedChunkEdits[] {
  if (!Array.isArray(rawEdits)) {
    throw new Error('Corrupted save data: edits must be an array.');
  }

  const maxIdx = chunkSize * chunkSize * chunkSize;
  const validated: SerializedChunkEdits[] = [];

  for (const chunkEntry of rawEdits) {
    if (!chunkEntry || typeof chunkEntry !== 'object') {
      throw new Error('Corrupted save data: invalid chunk edit entry.');
    }
    const obj = chunkEntry as { key?: unknown; entries?: unknown };
    if (typeof obj.key !== 'string' || obj.key.length === 0 || !Array.isArray(obj.entries)) {
      throw new Error('Corrupted save data: chunk edit missing valid key or entries.');
    }
    const validEntries: Array<[number, number]> = [];
    for (const pair of obj.entries) {
      if (!Array.isArray(pair) || pair.length !== 2) {
        throw new Error(`Corrupted save data: invalid voxel tuple in chunk "${obj.key}".`);
      }
      const [idx, voxelId] = pair as [unknown, unknown];
      if (
        typeof idx !== 'number' ||
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx >= maxIdx ||
        typeof voxelId !== 'number' ||
        !Number.isInteger(voxelId) ||
        !defaultVoxelRegistry.get(voxelId)
      ) {
        throw new Error(`Corrupted save data: out-of-range voxel edit in chunk "${obj.key}".`);
      }
      validEntries.push([idx, voxelId]);
    }
    if (validEntries.length > 0) {
      validated.push({ key: obj.key, entries: validEntries });
    }
  }

  return validated;
}

function validateSimulationSnapshot(raw: unknown): WorldSimulationSnapshotV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Corrupted save data: simulation snapshot must be an object.');
  }
  const sim = raw as Partial<WorldSimulationSnapshotV2>;
  if (!sim.clock || typeof sim.clock !== 'object' || typeof sim.clock.ticks !== 'number') {
    throw new Error('Corrupted save data: missing simulation clock state.');
  }
  if (!sim.factions || !Array.isArray(sim.factions.factions)) {
    throw new Error('Corrupted save data: invalid faction state.');
  }
  if (!sim.settlements || !Array.isArray(sim.settlements.settlements)) {
    throw new Error('Corrupted save data: invalid settlement state.');
  }
  if (!sim.entities || !Array.isArray(sim.entities.entities)) {
    throw new Error('Corrupted save data: invalid entity state.');
  }
  if (!sim.fluids || !Array.isArray(sim.fluids.fluidMeta)) {
    throw new Error('Corrupted save data: invalid fluid simulation state.');
  }
  if (!sim.magic || !Array.isArray(sim.magic.projectiles)) {
    throw new Error('Corrupted save data: invalid magic system state.');
  }

  return {
    clock: {
      ticks: Math.max(0, Math.floor(sim.clock.ticks)),
      totalSimTimeSeconds: Math.max(0, Number(sim.clock.totalSimTimeSeconds ?? 0)),
      speedMultiplier: Number(sim.clock.speedMultiplier ?? 1),
      paused: Boolean(sim.clock.paused),
      secondsPerGameDay: Math.max(10, Number(sim.clock.secondsPerGameDay ?? 120)),
    },
    timeOfDay: typeof sim.timeOfDay === 'number' && Number.isFinite(sim.timeOfDay) ? sim.timeOfDay : 0.38,
    autoDayNight: Boolean(sim.autoDayNight),
    worldRules: {
      ...createDefaultWorldRules(),
      ...(sim.worldRules ?? {}),
    },
    factions: sim.factions,
    settlements: {
      nextSettlementId: Math.max(1, Number(sim.settlements.nextSettlementId ?? 1)),
      nextJobId: Math.max(1, Number(sim.settlements.nextJobId ?? 1)),
      nextSiteId: Math.max(1, Number(sim.settlements.nextSiteId ?? 1)),
      settlements: sim.settlements.settlements,
      sites: Array.isArray(sim.settlements.sites) ? sim.settlements.sites : [],
    },
    entities: sim.entities,
    fluids: sim.fluids,
    magic: sim.magic,
  };
}

/**
 * Migrates a SavedWorldRecordV2 (and legacy simulation snapshot) into modular SavedWorldRecordV3.
 */
export function migrateV2ToV3(v2: SavedWorldRecordV2): SavedWorldRecordV3 {
  const sim = v2.simulation;
  const pluginStates: Record<string, unknown> = {};
  const enabledPlugins = [{ id: 'core:standard-materials', version: '0.3.0' }];

  if (sim) {
    pluginStates['core:fluid-physics'] = structuredClone(sim.fluids);
    pluginStates['ecology:wildlife'] = structuredClone(sim.entities);
    pluginStates['fantasy:magic'] = structuredClone(sim.magic);
    pluginStates['fantasy:civilization'] = {
      factions: structuredClone(sim.factions),
      settlements: structuredClone(sim.settlements),
    };
    enabledPlugins.push(
      { id: 'core:fluid-physics', version: '0.3.0' },
      { id: 'ecology:wildlife', version: '0.3.0' },
      { id: 'fantasy:species', version: '0.3.0' },
      { id: 'fantasy:rpg-progression', version: '0.3.0' },
      { id: 'fantasy:magic', version: '0.3.0' },
      { id: 'fantasy:civilization', version: '0.3.0' },
      { id: 'fantasy:god-mode', version: '0.3.0' },
    );
  }

  return {
    engineVersion: ENGINE_VERSION,
    formatVersion: MODULAR_SAVE_FORMAT_VERSION,
    id: v2.id,
    name: v2.name,
    seed: v2.seed,
    createdAt: v2.createdAt,
    updatedAt: v2.updatedAt,
    config: structuredClone(v2.config),
    generatorId: 'voxel-world-generator',
    generatorVersion: String(v2.config.generatorVersion ?? '1.0.0'),
    materialMapping: defaultVoxelRegistry.exportNamespaceMapping(),
    edits: v2.edits,
    clock: sim?.clock ?? {
      ticks: 0,
      totalSimTimeSeconds: 0,
      speedMultiplier: 1,
      paused: false,
      secondsPerGameDay: 120,
    },
    timeOfDay: sim?.timeOfDay ?? 0.38,
    autoDayNight: sim?.autoDayNight ?? false,
    worldRules: sim?.worldRules ?? createDefaultWorldRules(),
    enabledPlugins,
    pluginStates,
    migratedFromVersion: v2.migratedFromVersion ?? 2,
  };
}

/**
 * Converts a modular SavedWorldRecordV3 back to SavedWorldRecordV2 bridge if fantasy plugin states exist,
 * enabling seamless bidirectional interoperability between EngineRuntime and VoxelEngine Studio.
 */
export function convertV3ToV2Bridge(v3: SavedWorldRecordV3): SavedWorldRecordV2 {
  const civState = v3.pluginStates['fantasy:civilization'] as
    | { factions?: WorldSimulationSnapshotV2['factions']; settlements?: WorldSimulationSnapshotV2['settlements'] }
    | undefined;
  const entitiesState = v3.pluginStates['ecology:wildlife'] as WorldSimulationSnapshotV2['entities'] | undefined;
  const fluidsState = v3.pluginStates['core:fluid-physics'] as WorldSimulationSnapshotV2['fluids'] | undefined;
  const magicState = v3.pluginStates['fantasy:magic'] as WorldSimulationSnapshotV2['magic'] | undefined;

  const hasFantasyOrSim = Boolean(civState || entitiesState || fluidsState || magicState);
  const simulation: WorldSimulationSnapshotV2 | null = hasFantasyOrSim
    ? {
        clock: { ...v3.clock },
        timeOfDay: v3.timeOfDay,
        autoDayNight: v3.autoDayNight,
        worldRules: { ...v3.worldRules },
        factions: civState?.factions ?? { nextFactionNum: 1, factions: [] },
        settlements: civState?.settlements ?? {
          nextSettlementId: 1,
          nextJobId: 1,
          nextSiteId: 1,
          settlements: [],
          sites: [],
        },
        entities: entitiesState ?? { seed: v3.seed, rngState: 0, nextId: 1, entities: [] },
        fluids: fluidsState ?? { fluidMeta: [], waterQueue: [], lavaQueue: [], fallingQueue: [] },
        magic: magicState ?? { nextId: 1, projectiles: [], bursts: [], lightningBolts: [], waypoints: [] },
      }
    : null;

  return {
    formatVersion: SAVE_FORMAT_VERSION,
    id: v3.id,
    name: v3.name,
    seed: v3.seed,
    createdAt: v3.createdAt,
    updatedAt: v3.updatedAt,
    config: structuredClone(v3.config),
    edits: v3.edits,
    simulation,
    ...(v3.migratedFromVersion ? { migratedFromVersion: v3.migratedFromVersion } : {}),
  };
}

/**
 * Validates and migrates raw saved records (v1, v2, or v3) into SavedWorldRecordV3.
 */
export function validateAndMigrateModularRecord(raw: unknown): SavedWorldRecordV3 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Corrupted save data: record must be an object.');
  }
  const obj = raw as Record<string, unknown>;
  const rawVersion = obj.formatVersion;

  if (rawVersion === MODULAR_SAVE_FORMAT_VERSION) {
    const validation = validateWorldConfig(obj.config as never);
    if (!validation.valid) {
      throw new Error(`Corrupted save config: ${validation.errors.join(' ')}`);
    }
    const config = structuredClone(obj.config as SavedWorldRecordV3['config']);
    const edits = validateChunkEdits(obj.edits ?? [], config.chunkSize);
    const clockRaw = (obj.clock ?? {}) as Partial<SavedWorldRecordV3['clock']>;
    const pluginStates =
      obj.pluginStates && typeof obj.pluginStates === 'object'
        ? (obj.pluginStates as Record<string, unknown>)
        : {};
    const enabledPlugins = Array.isArray(obj.enabledPlugins) ? obj.enabledPlugins : [];

    return {
      engineVersion: typeof obj.engineVersion === 'string' ? obj.engineVersion : ENGINE_VERSION,
      formatVersion: MODULAR_SAVE_FORMAT_VERSION,
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : generateWorldSaveId(config.worldName),
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name : config.worldName,
      seed: typeof obj.seed === 'string' && obj.seed ? obj.seed : config.seed,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
      config,
      generatorId: typeof obj.generatorId === 'string' ? obj.generatorId : 'voxel-world-generator',
      generatorVersion: String(obj.generatorVersion ?? config.generatorVersion ?? '1.0.0'),
      materialMapping:
        obj.materialMapping && typeof obj.materialMapping === 'object'
          ? (obj.materialMapping as Record<string, number>)
          : defaultVoxelRegistry.exportNamespaceMapping(),
      edits,
      clock: {
        ticks: Math.max(0, Math.floor(Number(clockRaw.ticks ?? 0))),
        totalSimTimeSeconds: Math.max(0, Number(clockRaw.totalSimTimeSeconds ?? 0)),
        speedMultiplier: Number(clockRaw.speedMultiplier ?? 1),
        paused: Boolean(clockRaw.paused),
        secondsPerGameDay: Math.max(10, Number(clockRaw.secondsPerGameDay ?? 120)),
      },
      timeOfDay: typeof obj.timeOfDay === 'number' ? obj.timeOfDay : 0.38,
      autoDayNight: Boolean(obj.autoDayNight),
      worldRules: {
        ...createDefaultWorldRules(),
        ...((obj.worldRules as object | undefined) ?? {}),
      },
      enabledPlugins,
      pluginStates,
      ...(typeof obj.migratedFromVersion === 'number'
        ? { migratedFromVersion: obj.migratedFromVersion }
        : {}),
    };
  }

  const v2 = validateAndMigrateWorldRecord(raw);
  return migrateV2ToV3(v2);
}

/**
 * Validates and migrates raw saved records (v1 legacy terrain-only, v2, or v3 bridged)
 * into a verified SavedWorldRecordV2 for VoxelEngine compatibility.
 */
export function validateAndMigrateWorldRecord(raw: unknown): SavedWorldRecordV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Corrupted save data: record must be an object.');
  }

  const obj = raw as Record<string, unknown>;
  const rawVersion = obj.formatVersion;

  if (rawVersion === MODULAR_SAVE_FORMAT_VERSION) {
    const v3 = validateAndMigrateModularRecord(raw);
    return convertV3ToV2Bridge(v3);
  }

  if (rawVersion !== undefined) {
    if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 1) {
      throw new Error(`Corrupted save data: invalid formatVersion (${String(rawVersion)}).`);
    }
    if (rawVersion > MODULAR_SAVE_FORMAT_VERSION) {
      throw new Error(
        `Unsupported save version v${rawVersion}. This build supports up to v${MODULAR_SAVE_FORMAT_VERSION}.`,
      );
    }
  }

  const validation = validateWorldConfig(obj.config as never);
  if (!validation.valid) {
    throw new Error(`Corrupted save config: ${validation.errors.join(' ')}`);
  }

  const config = structuredClone(obj.config as SavedWorldRecordV2['config']);
  const edits = validateChunkEdits(obj.edits ?? [], config.chunkSize);
  const now = Date.now();
  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id
      : generateWorldSaveId(config.worldName);
  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0 ? obj.name : config.worldName;
  const seed =
    typeof obj.seed === 'string' && obj.seed.length > 0 ? obj.seed : config.seed;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now;
  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : updatedAt;

  // V1 -> V2 migration (terrain-only save)
  if (rawVersion === undefined || rawVersion === 1) {
    return {
      formatVersion: SAVE_FORMAT_VERSION,
      id,
      name,
      seed,
      createdAt,
      updatedAt,
      config,
      edits,
      simulation: null,
      migratedFromVersion: 1,
    };
  }

  const simulation =
    obj.simulation === null || obj.simulation === undefined
      ? null
      : validateSimulationSnapshot(obj.simulation);

  return {
    formatVersion: SAVE_FORMAT_VERSION,
    id,
    name,
    seed,
    createdAt,
    updatedAt,
    config,
    edits,
    simulation,
    ...(typeof obj.migratedFromVersion === 'number'
      ? { migratedFromVersion: obj.migratedFromVersion }
      : {}),
  };
}

export function serializeWorldExportJson(record: SavedWorldRecordV2): string {
  const payload: ExportedWorldFileV2 = {
    format: 'voxel-world-engine',
    version: SAVE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    record,
  };
  return JSON.stringify(payload, null, 2);
}

export function serializeModularWorldExportJson(record: SavedWorldRecordV3): string {
  const payload: ExportedWorldFileV3 = {
    format: 'voxel-world-engine',
    version: MODULAR_SAVE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    record,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateWorldJson(jsonText: string): SavedWorldRecordV2 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON world file: failed to parse JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid world file: root must be a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== undefined && obj.format !== 'voxel-world-engine') {
    throw new Error(`Unsupported file format "${String(obj.format)}".`);
  }

  if ((obj.version === 2 || obj.version === 3) && obj.record && typeof obj.record === 'object') {
    return validateAndMigrateWorldRecord(obj.record);
  }

  return validateAndMigrateWorldRecord(obj);
}

export function parseAndValidateModularWorldJson(jsonText: string): SavedWorldRecordV3 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON world file: failed to parse JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid world file: root must be a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== undefined && obj.format !== 'voxel-world-engine') {
    throw new Error(`Unsupported file format "${String(obj.format)}".`);
  }

  if ((obj.version === 2 || obj.version === 3) && obj.record && typeof obj.record === 'object') {
    return validateAndMigrateModularRecord(obj.record);
  }

  return validateAndMigrateModularRecord(obj);
}

export function summarizeSavedWorld(record: SavedWorldRecordV2 | SavedWorldRecordV3): SavedWorldSummary {
  // The bridge is used only for read-only legacy summary fields, never for storage.
  const sim = (record.formatVersion === 3 ? convertV3ToV2Bridge(record) : record).simulation;
  let calendarLabel = 'New World';
  let worldTicks = 0;
  if (sim?.clock) {
    const tmpClock = new SimulationClock(20, sim.clock.secondsPerGameDay || 120);
    tmpClock.restore(sim.clock);
    worldTicks = tmpClock.getTickCount();
    calendarLabel = tmpClock.formatCalendarLabel();
  }

  return {
    id: record.id,
    name: record.name,
    seed: record.seed,
    formatVersion: record.formatVersion,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    dimensions: `${record.config.worldWidth}×${record.config.worldLength}×${record.config.worldHeight}`,
    editCount: record.edits.reduce((acc, c) => acc + c.entries.length, 0),
    entityCount: sim ? sim.entities.entities.length : 0,
    settlementCount: sim ? sim.settlements.settlements.length : 0,
    factionCount: sim ? sim.factions.factions.length : 0,
    worldTicks,
    calendarLabel,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveWorldToIndexedDB(rawRecord: SavedWorldRecordV2): Promise<SavedWorldRecordV2> {
  const verified = validateAndMigrateWorldRecord(rawRecord);
  return writeWorldRecord(verified);
}

export async function saveModularWorldToIndexedDB(rawRecord: SavedWorldRecordV3): Promise<SavedWorldRecordV3> {
  return writeWorldRecord(validateAndMigrateModularRecord(rawRecord));
}

async function writeWorldRecord<T extends SavedWorldRecordV2 | SavedWorldRecordV3>(verified: T): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(verified);
    tx.oncomplete = () => {
      db.close();
      resolve(verified);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save world.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('World save transaction aborted.'));
    };
  });
}

export async function loadWorldFromIndexedDB(id: string): Promise<SavedWorldRecordV2 | null> {
  return readWorldRecord(id, validateAndMigrateWorldRecord);
}

export async function loadModularWorldFromIndexedDB(id: string): Promise<SavedWorldRecordV3 | null> {
  return readWorldRecord(id, validateAndMigrateModularRecord);
}

async function readWorldRecord<T>(id: string, validate: (record: unknown) => T): Promise<T | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      if (!req.result) {
        resolve(null);
        return;
      }
      try {
        resolve(validate(req.result));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to validate saved world.'));
      }
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to load world.'));
    };
  });
}

export async function listSavedWorldsFromIndexedDB(): Promise<SavedWorldSummary[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rawRecords = (req.result as unknown[]) ?? [];
      const summaries: SavedWorldSummary[] = [];
      for (const raw of rawRecords) {
        try {
          const verified = validateAndMigrateModularRecord(raw);
          summaries.push(summarizeSavedWorld(verified));
        } catch {
          // Skip corrupted records safely so one broken entry cannot brick the saved-world modal
        }
      }
      summaries.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(summaries);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to list saved worlds.'));
    };
  });
}

export async function deleteSavedWorldFromIndexedDB(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete saved world.'));
    };
  });
}
