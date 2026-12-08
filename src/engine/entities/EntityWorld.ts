import type { EntityOrder, WorldEntity } from '../../types/entity';
import type { EngineEventBus } from '../core/EventBus';
import { EntitySpatialIndex } from './EntitySpatialIndex';

export interface TransformComponent {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface VelocityComponent {
  vx: number;
  vy: number;
  vz: number;
}

export interface ColliderComponent {
  radius: number;
  height: number;
  solid: boolean;
}

export interface HealthComponent {
  hp: number;
  maxHp: number;
  dead: boolean;
}

export interface MovementComponent {
  baseSpeed: number;
  swims: boolean;
  amphibious: boolean;
  grounded: boolean;
}

export interface NavigationComponent {
  targetX: number | null;
  targetZ: number | null;
  waypoints: Array<{ x: number; z: number }>;
}

export interface RenderableComponent {
  kind: string;
  scale: number;
  visible: boolean;
}

export interface InventoryComponent {
  items: Record<string, number>;
}

export interface BehaviourComponent {
  state: string;
  timer: number;
  order: EntityOrder | null;
}

export interface InteractionComponent {
  selectable: boolean;
  interactRadius: number;
}

export interface EntityRecord {
  id: string;
  kind: string;
  tags: Set<string>;
}

/**
 * Reusable component-backed Entity World with Spatial Indexing and EventBus integration.
 * Includes a lossless adapter (syncLegacyEntity) for existing WorldEntity simulations.
 */
export class EntityWorld {
  readonly spatialIndex: EntitySpatialIndex;
  private readonly entities = new Map<string, EntityRecord>();
  private readonly componentStores = new Map<string, Map<string, unknown>>();
  private readonly registeredComponents = new Set<string>([
    'Transform',
    'Velocity',
    'Collider',
    'Health',
    'Movement',
    'Navigation',
    'Renderable',
    'Inventory',
    'Behaviour',
    'Interaction',
  ]);
  private nextId = 1;
  private eventBus: EngineEventBus | null;

  constructor(cellSize = 8, eventBus: EngineEventBus | null = null) {
    this.spatialIndex = new EntitySpatialIndex(cellSize);
    this.eventBus = eventBus;
  }

  attachEventBus(bus: EngineEventBus | null): void {
    this.eventBus = bus;
  }

  registerComponentType(componentName: string): void {
    this.registeredComponents.add(componentName);
  }

  hasComponentType(componentName: string): boolean {
    return this.registeredComponents.has(componentName);
  }

  getRegisteredComponentTypes(): string[] {
    return Array.from(this.registeredComponents);
  }

  createEntity(kind: string, explicitId?: string, tags: string[] = []): EntityRecord {
    const id = explicitId ?? `${kind}-${this.nextId++}`;
    if (this.entities.has(id)) {
      return this.entities.get(id)!;
    }
    const record: EntityRecord = { id, kind, tags: new Set(tags) };
    this.entities.set(id, record);
    this.eventBus?.emit('entity.created', { id, kind });
    return record;
  }

  removeEntity(id: string): boolean {
    const rec = this.entities.get(id);
    if (!rec) return false;
    this.entities.delete(id);
    this.spatialIndex.remove(id);
    for (const store of this.componentStores.values()) {
      store.delete(id);
    }
    this.eventBus?.emit('entity.removed', { id, kind: rec.kind });
    return true;
  }

  hasEntity(id: string): boolean {
    return this.entities.has(id);
  }

  getEntity(id: string): EntityRecord | undefined {
    return this.entities.get(id);
  }

  getCount(): number {
    return this.entities.size;
  }

  setComponent<T>(id: string, componentName: string, value: T): void {
    if (componentName === 'Transform') {
      const transform = value as TransformComponent | null;
      if (!transform || ![transform.x, transform.y, transform.z, transform.yaw].every(Number.isFinite)) {
        throw new Error('Transform coordinates and yaw must be finite.');
      }
    }
    if (!this.entities.has(id)) {
      throw new Error(`Cannot attach component "${componentName}" to unknown entity "${id}".`);
    }
    this.registeredComponents.add(componentName);
    let store = this.componentStores.get(componentName);
    if (!store) {
      store = new Map();
      this.componentStores.set(componentName, store);
    }
    store.set(id, value);

    if (componentName === 'Transform') {
      const tr = value as unknown as TransformComponent;
      this.spatialIndex.update(id, tr.x, tr.y, tr.z);
      this.eventBus?.emit('entity.moved', { id, x: tr.x, y: tr.y, z: tr.z });
    }
  }

  getComponent<T>(id: string, componentName: string): T | undefined {
    return this.componentStores.get(componentName)?.get(id) as T | undefined;
  }

  hasComponent(id: string, componentName: string): boolean {
    return this.componentStores.get(componentName)?.has(id) ?? false;
  }

  removeComponent(id: string, componentName: string): boolean {
    const removed = this.componentStores.get(componentName)?.delete(id) ?? false;
    if (componentName === 'Transform') this.spatialIndex.remove(id);
    return removed;
  }

  queryByComponents(componentNames: ReadonlyArray<string>): EntityRecord[] {
    const results: EntityRecord[] = [];
    for (const [id, rec] of this.entities.entries()) {
      let match = true;
      for (const name of componentNames) {
        if (!this.componentStores.get(name)?.has(id)) {
          match = false;
          break;
        }
      }
      if (match) results.push(rec);
    }
    return results;
  }

  queryRadius(
    cx: number,
    cz: number,
    radius: number,
    options?: {
      kind?: string;
      requiredComponents?: ReadonlyArray<string>;
      factionId?: string;
    },
  ): EntityRecord[] {
    const ids = this.spatialIndex.queryRadius(cx, cz, radius, (id) => {
      const rec = this.entities.get(id);
      if (!rec) return false;
      if (options?.kind && rec.kind !== options.kind) return false;
      if (options?.requiredComponents) {
        for (const c of options.requiredComponents) {
          if (!this.hasComponent(id, c)) return false;
        }
      }
      if (options?.factionId) {
        const faction = this.getComponent<{ factionId: string | null }>(id, 'Faction');
        if (!faction || faction.factionId !== options.factionId) return false;
      }
      return true;
    });
    return ids.map((id) => this.entities.get(id)!).filter(Boolean);
  }

  queryBox(minX: number, minZ: number, maxX: number, maxZ: number, kind?: string): EntityRecord[] {
    const ids = this.spatialIndex.queryBox(minX, minZ, maxX, maxZ, (id) => {
      const rec = this.entities.get(id);
      return Boolean(rec && (!kind || rec.kind === kind));
    });
    return ids.map((id) => this.entities.get(id)!).filter(Boolean);
  }

  /**
   * Adapter syncing legacy SpawnManager WorldEntity instances into EntityWorld + SpatialIndex
   * without duplicating business logic or rewriting existing AI.
   */
  syncLegacyEntity(ent: WorldEntity): void {
    if (!this.entities.has(ent.id)) {
      this.createEntity(ent.kind, ent.id, [ent.role]);
    }
    if (ent.dead) this.spatialIndex.remove(ent.id);
    else this.spatialIndex.update(ent.id, ent.x, ent.y, ent.z);

    // Update core components without flooding entity.moved unless needed
    this.setComponentRaw<TransformComponent>(ent.id, 'Transform', {
      x: ent.x,
      y: ent.y,
      z: ent.z,
      yaw: ent.yaw,
    });
    if (ent.dead) this.removeComponent(ent.id, 'Transform');
    this.setComponentRaw(ent.id, 'Identity', { name: ent.name });
    this.setComponentRaw<VelocityComponent>(ent.id, 'Velocity', {
      vx: ent.vx,
      vy: ent.vy,
      vz: ent.vz,
    });
    this.setComponentRaw<HealthComponent>(ent.id, 'Health', {
      hp: ent.hp,
      maxHp: ent.maxHp,
      dead: ent.dead,
    });
    this.setComponentRaw<MovementComponent>(ent.id, 'Movement', {
      baseSpeed: ent.stats?.moveSpeed ?? 3,
      swims: ent.kind !== 'golem',
      amphibious: ent.kind === 'golem' || ent.kind === 'crab',
      grounded: ent.grounded,
    });
    this.setComponentRaw<BehaviourComponent>(ent.id, 'Behaviour', {
      state: ent.state,
      timer: ent.stateTimer,
      order: ent.order,
    });
    if (ent.factionId !== undefined) {
      this.setComponentRaw(ent.id, 'Faction', {
        factionId: ent.factionId,
        settlementId: ent.settlementId,
        role: ent.role,
      });
    }
  }

  private setComponentRaw<T>(id: string, name: string, value: T): void {
    this.registeredComponents.add(name);
    let store = this.componentStores.get(name);
    if (!store) {
      store = new Map();
      this.componentStores.set(name, store);
    }
    store.set(id, value);
  }

  clear(): void {
    for (const id of [...this.entities.keys()]) this.removeEntity(id);
    this.componentStores.clear();
    this.spatialIndex.clear();
    this.nextId = 1;
  }
}
