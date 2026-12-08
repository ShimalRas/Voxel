import type { ChunkCoord } from '../../types/chunk';
import type { WorldConfig } from '../../types/world';

export interface CoreEngineEvents {
  'world.created': { worldId: string; seed: string; config: WorldConfig };
  'world.loaded': { worldId: string; seed: string; formatVersion: number };
  'world.disposed': { worldId: string };
  'voxel.changed': { wx: number; wy: number; wz: number; prevId: number | null; nextId: number };
  'chunk.generated': { coord: ChunkCoord; isEmpty: boolean };
  'chunk.loaded': { key: string; coord: ChunkCoord };
  'chunk.unloaded': { key: string };
  'entity.created': { id: string; kind: string };
  'entity.removed': { id: string; kind?: string };
  'entity.moved': { id: string; x: number; y: number; z: number };
  'simulation.tick': { tick: number; dt: number };
  'simulation.paused': { tick: number };
  'simulation.resumed': { tick: number };
}

export type CoreEventName = keyof CoreEngineEvents;
export type EventHandler<T = unknown> = (payload: T) => void;

interface ListenerEntry {
  handler: EventHandler<unknown>;
  ownerId: string | null;
  once: boolean;
}

/**
 * Typed publish/subscribe EventBus supporting core lifecycle events,
 * namespaced plugin events, one-shot listeners, and automatic per-owner cleanup.
 */
export class EngineEventBus {
  private readonly listeners = new Map<string, Set<ListenerEntry>>();

  on<K extends CoreEventName>(
    event: K,
    handler: EventHandler<CoreEngineEvents[K]>,
    ownerId: string | null = null,
  ): () => void {
    return this.addEntry(event, handler as EventHandler<unknown>, ownerId, false);
  }

  once<K extends CoreEventName>(
    event: K,
    handler: EventHandler<CoreEngineEvents[K]>,
    ownerId: string | null = null,
  ): () => void {
    return this.addEntry(event, handler as EventHandler<unknown>, ownerId, true);
  }

  emit<K extends CoreEventName>(event: K, payload: CoreEngineEvents[K]): void {
    this.dispatch(event, payload);
  }

  /**
   * Registers a namespaced plugin/game event listener (e.g. "fantasy:spell.cast").
   */
  onCustom<T = unknown>(
    event: string,
    handler: EventHandler<T>,
    ownerId: string | null = null,
  ): () => void {
    return this.addEntry(event, handler as EventHandler<unknown>, ownerId, false);
  }

  emitCustom<T = unknown>(event: string, payload: T): void {
    this.dispatch(event, payload);
  }

  /**
   * Unsubscribes all listeners belonging to a given plugin or subsystem owner ID.
   */
  offOwner(ownerId: string): number {
    let removed = 0;
    for (const [event, entries] of this.listeners.entries()) {
      for (const entry of [...entries]) {
        if (entry.ownerId === ownerId) {
          entries.delete(entry);
          removed++;
        }
      }
      if (entries.size === 0) {
        this.listeners.delete(event);
      }
    }
    return removed;
  }

  getListenerCount(event?: string): number {
    if (event !== undefined) {
      return this.listeners.get(event)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.listeners.values()) {
      total += set.size;
    }
    return total;
  }

  clear(): void {
    this.listeners.clear();
  }

  private addEntry(
    event: string,
    handler: EventHandler<unknown>,
    ownerId: string | null,
    once: boolean,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const entry: ListenerEntry = { handler, ownerId, once };
    set.add(entry);
    return () => {
      const current = this.listeners.get(event);
      if (current) {
        current.delete(entry);
        if (current.size === 0) {
          this.listeners.delete(event);
        }
      }
    };
  }

  private dispatch(event: string, payload: unknown): void {
    const entries = this.listeners.get(event);
    if (!entries || entries.size === 0) return;

    for (const entry of [...entries]) {
      if (entry.once) {
        entries.delete(entry);
      }
      entry.handler(payload);
    }
    if (entries.size === 0) {
      this.listeners.delete(event);
    }
  }
}
