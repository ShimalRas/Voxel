import type { EntityKind, WorldEntity } from '../../types/entity';

export class EntityRegistry {
  private readonly entities = new Map<string, WorldEntity>();
  private readonly listeners = new Set<(kind: 'created' | 'removed', entity: WorldEntity) => void>();
  private readonly insertionOrder = new Map<string, number>();
  private nextOrder = 0;

  getInsertionOrder(id: string): number { return this.insertionOrder.get(id) ?? Infinity; }

  subscribe(listener: (kind: 'created' | 'removed', entity: WorldEntity) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  register(entity: WorldEntity): void {
    if (!this.entities.has(entity.id)) this.insertionOrder.set(entity.id, this.nextOrder++);
    this.entities.set(entity.id, entity);
    for (const listener of this.listeners) listener('created', entity);
  }

  unregister(id: string): void {
    const entity = this.entities.get(id);
    if (!entity) return;
    this.entities.delete(id);
    this.insertionOrder.delete(id);
    for (const listener of this.listeners) listener('removed', entity);
  }

  get(id: string): WorldEntity | undefined {
    return this.entities.get(id);
  }

  getAll(): WorldEntity[] {
    return Array.from(this.entities.values());
  }

  getByKind(kind: EntityKind): WorldEntity[] {
    const out: WorldEntity[] = [];
    for (const e of this.entities.values()) {
      if (e.kind === kind) out.push(e);
    }
    return out;
  }

  getCount(): number {
    return this.entities.size;
  }

  clear(): void {
    for (const id of [...this.entities.keys()]) this.unregister(id);
  }
}
