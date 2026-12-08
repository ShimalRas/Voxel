import type { WorldConfig } from '../../types/world';
import type { ChunkManager } from '../chunks/ChunkManager';
import type { EngineEventBus } from '../core/EventBus';
import type { SystemScheduler } from '../core/SystemScheduler';
import type { EntityWorld } from '../entities/EntityWorld';
import type { EngineRegistries } from '../registries/ContentRegistry';
import type { SimulationClock } from '../simulation/SimulationClock';
import type { VoxelRegistry } from '../voxels/VoxelRegistry';
import type { WorldDataStore } from '../world/WorldDataStore';
import type { WorldQueryService } from '../world/WorldQueryService';

export interface EnginePluginContext {
  readonly engineVersion: string;
  getConfig(): WorldConfig;
  getTimeOfDay(): number;
  readonly worldData: WorldDataStore;
  readonly worldQuery: WorldQueryService;
  readonly chunkManager: ChunkManager;
  readonly clock: SimulationClock;
  readonly events: EngineEventBus;
  readonly scheduler: SystemScheduler;
  readonly entities: EntityWorld;
  readonly registries: EngineRegistries;
  readonly voxelRegistry: VoxelRegistry;
  getPluginService<T = unknown>(pluginId: string): T | undefined;
  registerPluginService<T = unknown>(pluginId: string, service: T): void;
}

export interface EnginePlugin<TConfig = Record<string, unknown>, TState = unknown> {
  readonly id: string;
  readonly version: string;
  readonly dependencies?: ReadonlyArray<string>;
  validateConfig?(config: TConfig): { valid: boolean; errors: string[] };
  initialize(ctx: EnginePluginContext, pluginConfig?: TConfig): void;
  onWorldCreated?(ctx: EnginePluginContext, worldConfig: WorldConfig): void;
  onWorldLoaded?(ctx: EnginePluginContext, worldConfig: WorldConfig): void;
  onWorldDisposed?(ctx: EnginePluginContext): void;
  serialize?(): TState;
  deserialize?(state: TState, ctx: EnginePluginContext): void;
  dispose?(ctx: EnginePluginContext): void;
}

interface RegisteredPluginRecord {
  plugin: EnginePlugin<unknown, unknown>;
  config?: unknown;
  initialized: boolean;
}

/**
 * Manages statically registered trusted TypeScript EnginePlugins:
 * - Validates duplicates, missing dependencies, circular dependencies, and plugin configs.
 * - Initializes in topological dependency order and disposes in reverse order.
 * - Cleans up plugin-owned EventBus listeners and SystemScheduler systems automatically.
 * - Preserves unknown plugin save data during deserializeAll/serializeAll round trips.
 */
export class PluginManager {
  private readonly records = new Map<string, RegisteredPluginRecord>();
  private readonly services = new Map<string, unknown>();
  private readonly preservedUnknownStates = new Map<string, unknown>();
  private initOrder: string[] = [];

  register<TConfig = Record<string, unknown>, TState = unknown>(
    plugin: EnginePlugin<TConfig, TState>,
    config?: TConfig,
  ): void {
    if (!plugin.id || typeof plugin.id !== 'string') {
      throw new Error('Plugin must declare a non-empty string id.');
    }
    if (this.records.has(plugin.id)) {
      throw new Error(`Duplicate plugin registration rejected: "${plugin.id}".`);
    }
    if (plugin.validateConfig && config !== undefined) {
      const check = plugin.validateConfig(config);
      if (!check.valid) {
        throw new Error(
          `Invalid configuration for plugin "${plugin.id}": ${check.errors.join('; ')}`,
        );
      }
    }

    this.records.set(plugin.id, {
      plugin: plugin as EnginePlugin<unknown, unknown>,
      config,
      initialized: false,
    });
  }

  has(pluginId: string): boolean {
    return this.records.has(pluginId);
  }

  get(pluginId: string): EnginePlugin | undefined {
    return this.records.get(pluginId)?.plugin;
  }

  getService<T = unknown>(pluginId: string): T | undefined {
    return this.services.get(pluginId) as T | undefined;
  }

  registerService<T = unknown>(pluginId: string, service: T): void {
    this.services.set(pluginId, service);
  }

  getRegisteredPlugins(): Array<{ id: string; version: string; initialized: boolean }> {
    const list: Array<{ id: string; version: string; initialized: boolean }> = [];
    const order = this.initOrder.length > 0 ? this.initOrder : Array.from(this.records.keys());
    for (const id of order) {
      const rec = this.records.get(id);
      if (rec) {
        list.push({ id, version: rec.plugin.version, initialized: rec.initialized });
      }
    }
    return list;
  }

  getPreservedUnknownStates(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of this.preservedUnknownStates.entries()) {
      out[k] = structuredClone(v);
    }
    return out;
  }

  clearPreservedState(): void {
    this.preservedUnknownStates.clear();
  }

  /**
   * Computes topological dependency initialization order or throws clearly on
   * missing dependencies or dependency cycles.
   */
  resolveOrder(): string[] {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const order: string[] = [];

    const visit = (id: string, stack: string[]) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        const cycleStart = stack.indexOf(id);
        const cyclePath = [...stack.slice(cycleStart >= 0 ? cycleStart : 0), id].join(' -> ');
        throw new Error(`Circular plugin dependency detected: ${cyclePath}`);
      }

      const rec = this.records.get(id);
      if (!rec) {
        const requester = stack[stack.length - 1] ?? 'root';
        throw new Error(`Missing plugin dependency "${id}" required by "${requester}".`);
      }

      visiting.add(id);
      for (const depId of rec.plugin.dependencies ?? []) {
        if (!this.records.has(depId)) {
          throw new Error(`Missing plugin dependency "${depId}" required by "${id}".`);
        }
        visit(depId, [...stack, id]);
      }
      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    for (const id of this.records.keys()) {
      visit(id, []);
    }

    this.initOrder = order;
    return [...order];
  }

  initializeAll(ctx: EnginePluginContext): string[] {
    const order = this.resolveOrder();
    for (const id of order) {
      const rec = this.records.get(id);
      if (!rec || rec.initialized) continue;
      rec.plugin.initialize(ctx, rec.config);
      rec.initialized = true;
    }
    return order;
  }

  notifyWorldCreated(ctx: EnginePluginContext, worldConfig: WorldConfig): void {
    const order = this.initOrder.length > 0 ? this.initOrder : this.resolveOrder();
    for (const id of order) {
      const rec = this.records.get(id);
      if (rec?.initialized) {
        rec.plugin.onWorldCreated?.(ctx, worldConfig);
      }
    }
  }

  notifyWorldLoaded(ctx: EnginePluginContext, worldConfig: WorldConfig): void {
    const order = this.initOrder.length > 0 ? this.initOrder : this.resolveOrder();
    for (const id of order) {
      const rec = this.records.get(id);
      if (rec?.initialized) {
        rec.plugin.onWorldLoaded?.(ctx, worldConfig);
      }
    }
  }

  notifyWorldDisposed(ctx: EnginePluginContext): void {
    const order = this.initOrder.length > 0 ? this.initOrder : Array.from(this.records.keys());
    for (let i = order.length - 1; i >= 0; i--) {
      const rec = this.records.get(order[i]);
      if (rec?.initialized) {
        rec.plugin.onWorldDisposed?.(ctx);
      }
    }
  }

  serializeAll(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    // Preserve unknown plugin states from earlier loaded saves so data is never silently dropped
    for (const [k, v] of this.preservedUnknownStates.entries()) {
      out[k] = structuredClone(v);
    }
    const order = this.initOrder.length > 0 ? this.initOrder : Array.from(this.records.keys());
    for (const id of order) {
      const rec = this.records.get(id);
      if (rec?.initialized && rec.plugin.serialize) {
        out[id] = rec.plugin.serialize();
      }
    }
    return out;
  }

  deserializeAll(
    pluginStates: Record<string, unknown>,
    ctx: EnginePluginContext,
  ): { restored: string[]; preservedUnknown: string[] } {
    this.preservedUnknownStates.clear();
    const restored: string[] = [];
    const preservedUnknown: string[] = [];
    const order = this.initOrder.length > 0 ? this.initOrder : this.resolveOrder();

    for (const id of order) {
      const rec = this.records.get(id);
      if (!rec?.initialized || !rec.plugin.deserialize) continue;
      if (Object.prototype.hasOwnProperty.call(pluginStates, id)) {
        rec.plugin.deserialize(pluginStates[id], ctx);
        restored.push(id);
      }
    }

    for (const [id, state] of Object.entries(pluginStates)) {
      if (!this.records.has(id)) {
        this.preservedUnknownStates.set(id, structuredClone(state));
        preservedUnknown.push(id);
      }
    }

    return { restored, preservedUnknown };
  }

  disposePlugin(id: string, ctx: EnginePluginContext): boolean {
    const rec = this.records.get(id);
    if (!rec) return false;
    if (rec.initialized) {
      rec.plugin.dispose?.(ctx);
      rec.initialized = false;
    }
    ctx.scheduler.unregisterByOwner(id);
    ctx.events.offOwner(id);
    this.services.delete(id);
    this.records.delete(id);
    this.initOrder = this.initOrder.filter((x) => x !== id);
    return true;
  }

  disposeAll(ctx: EnginePluginContext): void {
    const order = [...(this.initOrder.length > 0 ? this.initOrder : Array.from(this.records.keys()))];
    for (let i = order.length - 1; i >= 0; i--) {
      this.disposePlugin(order[i], ctx);
    }
    this.services.clear();
    this.initOrder = [];
  }
}
