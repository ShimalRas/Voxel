import type { EntityKind, WorldEntity } from '../../types/entity';

export class EntityRegistry {
  private readonly entities = new Map<string, WorldEntity>();

  register(entity: WorldEntity): void {
    this.entities.set(entity.id, entity);
  }

  unregister(id: string): void {
    this.entities.delete(id);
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
    this.entities.clear();
  }
}
