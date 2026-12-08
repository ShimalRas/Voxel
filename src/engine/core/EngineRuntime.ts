import {
  createDefaultWorldRules,
  ENGINE_VERSION,
  MODULAR_SAVE_FORMAT_VERSION,
  type SavedWorldRecordV3,
  type WorldRules,
} from '../../types/persistence';
import type { WorldConfig } from '../../types/world';
import { ChunkManager } from '../chunks/ChunkManager';
import { ChunkRenderManager } from '../chunks/ChunkRenderManager';
import { EntityWorld } from '../entities/EntityWorld';
import {
  generateWorldSaveId,
  validateAndMigrateModularRecord,
} from '../persistence/WorldStorage';
import { PluginManager, type EnginePlugin, type EnginePluginContext } from '../plugins/PluginManager';
import { EngineRegistries } from '../registries/ContentRegistry';
import { NullRenderBackend, type RenderBackend } from '../rendering/RenderBackend';
import { SimulationClock } from '../simulation/SimulationClock';
import { defaultVoxelRegistry, VoxelRegistry } from '../voxels/VoxelRegistry';
import { WorkerPool } from '../workers/WorkerPool';
import { VoxelEditStore, type SerializedChunkEdits } from '../world/VoxelEditStore';
import { validateWorldConfig } from '../world/WorldConfigValidator';
import { WorldDataStore } from '../world/WorldDataStore';
import { WorldQueryService } from '../world/WorldQueryService';
import { EngineEventBus } from './EventBus';
import { SystemScheduler } from './SystemScheduler';

export interface EngineRuntimeOptions {
  config: WorldConfig;
  renderBackend?: RenderBackend;
  voxelRegistry?: VoxelRegistry;
  plugins?: ReadonlyArray<EnginePlugin<unknown, unknown>>;
  worldRules?: Partial<WorldRules>;
  tickRateHz?: number;
  secondsPerGameDay?: number;
  spatialCellSize?: number;
}

export interface EngineRuntimeSnapshot {
  worldId: string;
  engineVersion: string;
  headless: boolean;
  initialized: boolean;
  tickCount: number;
  calendarLabel: string;
  simTimeSeconds: number;
  entityCount: number;
  loadedChunks: number;
  editedVoxels: number;
  enabledPlugins: Array<{ id: string; version: string; initialized: boolean }>;
  systemMetrics: ReturnType<SystemScheduler['getMetrics']>;
  timing: ReturnType<SimulationClock['getTimingSnapshot']>;
}

/**
 * Pure, renderer-independent EngineRuntime.
 * Decouples authoritative WorldDataStore, simulation clock, SystemScheduler, EventBus,
 * EntityWorld + SpatialIndex, ContentRegistries, and PluginManager from Three.js, React, and fantasy game rules.
 * Runs cleanly headlessly (via NullRenderBackend) or graphically (via ThreeRenderAdapter).
 */
export class EngineRuntime {
  readonly engineVersion = ENGINE_VERSION;
  private config: WorldConfig;
  private worldId: string;
  private createdAt = Date.now();
  private worldRules: WorldRules;
  private initialized = false;
  private disposed = false;
  private timeOfDay = 0.38;
  private autoDayNight = false;

  readonly voxelRegistry: VoxelRegistry;
  readonly registries = new EngineRegistries();
  readonly events = new EngineEventBus();
  readonly scheduler = new SystemScheduler();
  readonly entities: EntityWorld;
  readonly editStore = new VoxelEditStore();
  readonly worldData: WorldDataStore;
  readonly worldQuery: WorldQueryService;
  readonly workerPool: WorkerPool;
  readonly renderBackend: RenderBackend;
  readonly chunkRenderManager: ChunkRenderManager;
  readonly chunkManager: ChunkManager;
  readonly clock: SimulationClock;
  readonly plugins = new PluginManager();

  private readonly pluginContext: EnginePluginContext;

  constructor(options: EngineRuntimeOptions) {
    const validation = validateWorldConfig(options.config);
    if (!validation.valid) {
      throw new Error(`Invalid WorldConfig: ${validation.errors.join(' ')}`);
    }

    this.config = structuredClone(options.config);
    this.worldId = generateWorldSaveId(this.config.worldName);
    this.worldRules = { ...createDefaultWorldRules(), ...(options.worldRules ?? {}) };
    this.voxelRegistry = options.voxelRegistry ?? defaultVoxelRegistry;

    this.entities = new EntityWorld(options.spatialCellSize ?? 8, this.events);
    this.worldData = new WorldDataStore(this.config, this.editStore, null, this.voxelRegistry);
    this.worldQuery = new WorldQueryService(this.worldData);
    this.workerPool = new WorkerPool(this.config.workerCount);

    this.renderBackend = options.renderBackend ?? new NullRenderBackend();
    this.chunkRenderManager = new ChunkRenderManager(this.renderBackend);
    this.chunkManager = new ChunkManager(
      this.config,
      this.workerPool,
      this.editStore,
      {
        onChunkMeshReady: (chunk, meshData) => {
          this.chunkRenderManager.handleMeshReady(chunk, meshData);
          this.events.emit('chunk.loaded', {
            key: chunk.key,
            coord: { cx: chunk.cx, cy: chunk.cy, cz: chunk.cz },
          });
        },
        onChunkUnloaded: (key) => {
          this.chunkRenderManager.handleChunkUnloaded(key);
          this.events.emit('chunk.unloaded', { key });
        },
      },
      this.worldData,
    );

    this.clock = new SimulationClock(
      options.tickRateHz ?? 20,
      options.secondsPerGameDay ?? 120,
    );
    this.clock.setPaused(false);
    this.clock.subscribe((tick, fixedDt) => {
      if (this.autoDayNight) {
        this.timeOfDay = (this.timeOfDay + fixedDt * 0.008) % 1;
        this.renderBackend.setTimeOfDay(this.timeOfDay);
      }
      this.scheduler.step(tick, fixedDt, this.clock.getTotalSimTimeSeconds());
      this.events.emit('simulation.tick', { tick, dt: fixedDt });
    });

    this.pluginContext = {
      engineVersion: this.engineVersion,
      getConfig: () => this.config,
      getTimeOfDay: () => this.timeOfDay,
      worldData: this.worldData,
      worldQuery: this.worldQuery,
      chunkManager: this.chunkManager,
      clock: this.clock,
      events: this.events,
      scheduler: this.scheduler,
      entities: this.entities,
      registries: this.registries,
      voxelRegistry: this.voxelRegistry,
      getPluginService: <T = unknown>(pluginId: string) => this.plugins.getService<T>(pluginId),
      registerPluginService: <T = unknown>(pluginId: string, service: T) =>
        this.plugins.registerService(pluginId, service),
    };

    for (const plugin of options.plugins ?? []) {
      this.plugins.register(plugin);
    }
  }

  getConfig(): WorldConfig {
    return this.config;
  }

  getWorldId(): string {
    return this.worldId;
  }

  setWorldId(id: string): void {
    if (!id.trim()) throw new Error('World ID cannot be empty.');
    this.worldId = id;
  }

  setAutoDayNight(enabled: boolean): void {
    this.autoDayNight = enabled;
  }

  isAutoDayNight(): boolean {
    return this.autoDayNight;
  }

  getWorldRules(): WorldRules {
    return { ...this.worldRules };
  }

  getTimeOfDay(): number {
    return this.timeOfDay;
  }

  setTimeOfDay(t: number): void {
    if (!Number.isFinite(t)) throw new Error('Daylight must be a finite number.');
    const fraction = t % 1;
    this.timeOfDay = fraction < 0 ? fraction + 1 : fraction;
    this.renderBackend.setTimeOfDay(this.timeOfDay);
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  getPluginContext(): EnginePluginContext {
    return this.pluginContext;
  }

  registerPlugin<TConfig = Record<string, unknown>, TState = unknown>(
    plugin: EnginePlugin<TConfig, TState>,
    pluginConfig?: TConfig,
  ): void {
    this.plugins.register(plugin, pluginConfig);
    if (this.initialized) {
      this.plugins.initializeAll(this.pluginContext);
    }
  }

  initialize(): void {
    if (this.initialized || this.disposed) return;
    this.plugins.initializeAll(this.pluginContext);
    this.scheduler.validateDependencies();
    this.initialized = true;
    this.plugins.notifyWorldCreated(this.pluginContext, this.config);
    this.events.emit('world.created', {
      worldId: this.worldId,
      seed: this.config.seed,
      config: this.config,
    });
  }

  createWorld(newConfig: WorldConfig, initialEdits?: SerializedChunkEdits[]): void {
    const validation = validateWorldConfig(newConfig);
    if (!validation.valid) {
      throw new Error(`Invalid WorldConfig: ${validation.errors.join(' ')}`);
    }
    if (!this.initialized) {
      this.initialize();
    }

    this.plugins.notifyWorldDisposed(this.pluginContext);
    this.events.emit('world.disposed', { worldId: this.worldId });

    this.config = structuredClone(newConfig);
    this.worldId = generateWorldSaveId(this.config.worldName);
    this.createdAt = Date.now();

    this.renderBackend.clearAllChunks();
    this.renderBackend.applyConfigSettings(this.config);
    this.chunkManager.resetWorld(this.config, true);
    if (initialEdits) this.editStore.deserialize(initialEdits);
    this.entities.clear();
    this.clock.reset();
    this.scheduler.reset();
    this.plugins.clearPreservedState();

    this.plugins.notifyWorldCreated(this.pluginContext, this.config);
    this.events.emit('world.created', {
      worldId: this.worldId,
      seed: this.config.seed,
      config: this.config,
    });
  }

  setVoxel(wx: number, wy: number, wz: number, voxelId: number): boolean {
    const delta = this.worldQuery.setVoxel(wx, wy, wz, voxelId);
    if (!delta) return false;
    this.events.emit('voxel.changed', {
      wx: delta.wx,
      wy: delta.wy,
      wz: delta.wz,
      prevId: delta.prevId,
      nextId: delta.nextId,
    });
    return true;
  }

  streamAround(wx: number, wz: number): void {
    this.chunkManager.update(wx, wz);
  }

  start(): void {
    this.clock.setPaused(false);
    this.events.emit('simulation.resumed', { tick: this.clock.getTickCount() });
  }

  pause(): void {
    this.clock.setPaused(true);
    this.events.emit('simulation.paused', { tick: this.clock.getTickCount() });
  }

  resume(): void {
    this.start();
  }

  setSpeed(mult: number): void {
    this.clock.setSpeedMultiplier(mult);
  }

  step(ticks = 1): void {
    if (!this.initialized) this.initialize();
    for (let i = 0; i < Math.max(1, Math.floor(ticks)); i++) {
      this.clock.stepOnce();
    }
  }

  advance(dtSeconds: number): void {
    if (this.disposed) return;
    if (!this.initialized) this.initialize();
    this.clock.advance(dtSeconds);
    const timing = this.clock.getTimingSnapshot();
    this.scheduler.setSpeedMetrics(timing.requestedSpeed, timing.effectiveSpeed);
  }

  saveWorld(override?: { id?: string; name?: string }): SavedWorldRecordV3 {
    const id = override?.id ?? this.worldId;
    const name = override?.name ?? this.config.worldName;
    this.worldId = id;

    return {
      engineVersion: this.engineVersion,
      formatVersion: MODULAR_SAVE_FORMAT_VERSION,
      id,
      name,
      seed: this.config.seed,
      createdAt: this.createdAt,
      updatedAt: Date.now(),
      config: structuredClone(this.config),
      generatorId: 'voxel-world-generator',
      generatorVersion: String(this.config.generatorVersion ?? '1.0.0'),
      materialMapping: this.voxelRegistry.exportNamespaceMapping(),
      edits: this.editStore.serialize(),
      clock: this.clock.serialize(),
      timeOfDay: this.timeOfDay,
      autoDayNight: this.autoDayNight,
      worldRules: { ...this.worldRules },
      enabledPlugins: this.plugins
        .getRegisteredPlugins()
        .map((p) => ({ id: p.id, version: p.version })),
      pluginStates: this.plugins.serializeAll(),
    };
  }

  loadWorld(rawRecord: unknown): {
    record: SavedWorldRecordV3;
    restoredPlugins: string[];
    preservedUnknownPlugins: string[];
  } {
    const record = validateAndMigrateModularRecord(rawRecord);
    if (!this.initialized) {
      this.plugins.initializeAll(this.pluginContext);
      this.initialized = true;
    }
    this.plugins.notifyWorldDisposed(this.pluginContext);
    this.events.emit('world.disposed', { worldId: this.worldId });

    this.config = structuredClone(record.config);
    this.worldId = record.id;
    this.createdAt = record.createdAt;
    this.timeOfDay = record.timeOfDay;
    this.autoDayNight = record.autoDayNight;
    this.worldRules = { ...createDefaultWorldRules(), ...record.worldRules };

    this.renderBackend.clearAllChunks();
    this.renderBackend.applyConfigSettings(this.config);
    this.renderBackend.setTimeOfDay(this.timeOfDay);

    this.editStore.deserialize(record.edits);
    this.chunkManager.resetWorld(this.config, false);
    this.entities.clear();
    this.clock.restore(record.clock);
    this.scheduler.reset();

    if (record.migratedFromVersion === 1 && Object.keys(record.pluginStates).length === 0) {
      this.plugins.notifyWorldCreated(this.pluginContext, this.config);
    }

    const { restored, preservedUnknown } = this.plugins.deserializeAll(
      record.pluginStates,
      this.pluginContext,
    );
    this.plugins.notifyWorldLoaded(this.pluginContext, this.config);

    this.events.emit('world.loaded', {
      worldId: this.worldId,
      seed: this.config.seed,
      formatVersion: record.formatVersion,
    });

    return {
      record,
      restoredPlugins: restored,
      preservedUnknownPlugins: preservedUnknown,
    };
  }

  getSnapshot(): EngineRuntimeSnapshot {
    return {
      worldId: this.worldId,
      engineVersion: this.engineVersion,
      headless: this.renderBackend.isHeadless,
      initialized: this.initialized,
      tickCount: this.clock.getTickCount(),
      calendarLabel: this.clock.formatCalendarLabel(),
      simTimeSeconds: Number(this.clock.getTotalSimTimeSeconds().toFixed(3)),
      entityCount: this.entities.getCount(),
      loadedChunks: this.chunkManager.getLoadedChunkCount(),
      editedVoxels: this.editStore.getEditCount(),
      enabledPlugins: this.plugins.getRegisteredPlugins(),
      systemMetrics: this.scheduler.getMetrics(),
      timing: this.clock.getTimingSnapshot(),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.initialized) {
      this.plugins.notifyWorldDisposed(this.pluginContext);
      this.plugins.disposeAll(this.pluginContext);
    }
    this.events.emit('world.disposed', { worldId: this.worldId });
    this.events.clear();
    this.scheduler.clear();
    this.entities.clear();
    this.workerPool.dispose();
    this.renderBackend.dispose();
  }
}

export function createEngineRuntime(options: EngineRuntimeOptions): EngineRuntime {
  const runtime = new EngineRuntime(options);
  runtime.initialize();
  return runtime;
}
