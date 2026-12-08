export interface NamespacedEntry<T> {
  namespacedId: string;
  numericId?: number;
  data: T;
}

/**
 * Generic data-driven registry keyed by stable namespaced identifiers (e.g. "standard:grass", "fantasy:dragonoid")
 * with optional numeric ID lookups for typed-array compatibility.
 */
export class ContentRegistry<T> {
  private readonly byNamespace = new Map<string, NamespacedEntry<T>>();
  private readonly byNumeric = new Map<number, NamespacedEntry<T>>();

  register(namespacedId: string, data: T, numericId?: number): void {
    if (!namespacedId.includes(':')) {
      throw new Error(`Content ID "${namespacedId}" must use "namespace:name" format.`);
    }
    const entry: NamespacedEntry<T> = { namespacedId, numericId, data };
    this.byNamespace.set(namespacedId, entry);
    if (numericId !== undefined) {
      this.byNumeric.set(numericId, entry);
    }
  }

  has(namespacedId: string): boolean {
    return this.byNamespace.has(namespacedId);
  }

  get(namespacedId: string): T | undefined {
    return this.byNamespace.get(namespacedId)?.data;
  }

  getByNumericId(numericId: number): T | undefined {
    return this.byNumeric.get(numericId)?.data;
  }

  getNamespacedId(numericId: number): string | undefined {
    return this.byNumeric.get(numericId)?.namespacedId;
  }

  resolveNumericId(namespacedId: string): number | undefined {
    return this.byNamespace.get(namespacedId)?.numericId;
  }

  exportMapping(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const entry of this.byNamespace.values()) {
      if (entry.numericId !== undefined) {
        out[entry.namespacedId] = entry.numericId;
      }
    }
    return out;
  }

  getAll(): NamespacedEntry<T>[] {
    return Array.from(this.byNamespace.values());
  }

  getCount(): number {
    return this.byNamespace.size;
  }

  clear(): void {
    this.byNamespace.clear();
    this.byNumeric.clear();
  }
}

/**
 * Bundle of extensible engine registries exposed via EngineRuntime & Public Engine SDK.
 */
export class EngineRegistries {
  readonly materials = new ContentRegistry<{ name: string; color: string; category: string }>();
  readonly entities = new ContentRegistry<{ name: string; category: string }>();
  readonly generators = new ContentRegistry<{ version: string; description: string }>();
  readonly physics = new ContentRegistry<{ description: string }>();
  readonly navigation = new ContentRegistry<{ description: string }>();
  readonly prefabs = new ContentRegistry<unknown>();
}
