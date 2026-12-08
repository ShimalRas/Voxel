export type SystemPhase =
  | 'input'
  | 'decisions'
  | 'navigation'
  | 'movement'
  | 'physics'
  | 'world-modifications'
  | 'gameplay'
  | 'cleanup'
  | 'render-sync';

export const SYSTEM_PHASE_ORDER: ReadonlyArray<SystemPhase> = [
  'input',
  'decisions',
  'navigation',
  'movement',
  'physics',
  'world-modifications',
  'gameplay',
  'cleanup',
  'render-sync',
];

export interface SystemUpdateContext {
  tick: number;
  fixedDt: number;
  effectiveDt: number;
  simTimeSeconds: number;
}

export interface ScheduledSystem {
  id: string;
  phase: SystemPhase;
  /** Target update rate in Hz (e.g. 20 for movement, 1-5 for decisions/economy). Default 20 Hz. */
  frequencyHz?: number;
  dependencies?: ReadonlyArray<string>;
  enabled?: boolean;
  budgetMs?: number;
  ownerId?: string;
  update(ctx: SystemUpdateContext): void;
}

interface InternalSystemEntry {
  spec: ScheduledSystem;
  intervalSeconds: number;
  accumulator: number;
  lastDurationMs: number;
  runCount: number;
}

export interface SystemMetricsSnapshot {
  id: string;
  phase: SystemPhase;
  frequencyHz: number;
  enabled: boolean;
  runCount: number;
  lastDurationMs: number;
  ownerId: string | null;
}

/**
 * Phase-ordered, dependency-sorted, multi-frequency system scheduler.
 * Allows physics, AI decisions, economies, and weather to step at independent frequencies
 * while tracking effective speed and per-system timings.
 */
export class SystemScheduler {
  private readonly systems = new Map<string, InternalSystemEntry>();
  private orderedIds: string[] = [];
  private orderDirty = false;
  private requestedSpeed = 1;
  private effectiveSpeed = 0;
  private validationDirty = true;

  register(spec: ScheduledSystem): void {
    if (this.systems.has(spec.id)) {
      throw new Error(`Duplicate system registration "${spec.id}".`);
    }
    const freq = Math.max(0.1, spec.frequencyHz ?? 20);
    this.systems.set(spec.id, {
      spec: {
        ...spec,
        enabled: spec.enabled ?? true,
      },
      intervalSeconds: 1 / freq,
      accumulator: 0,
      lastDurationMs: 0,
      runCount: 0,
    });
    this.orderDirty = true;
    this.validationDirty = true;
    try {
      this.rebuildOrder();
    } catch (error) {
      this.systems.delete(spec.id);
      this.orderDirty = true;
      throw error;
    }
  }

  unregister(systemId: string): boolean {
    const ok = this.systems.delete(systemId);
    if (ok) { this.orderDirty = true; this.validationDirty = true; }
    return ok;
  }

  unregisterByOwner(ownerId: string): number {
    let count = 0;
    for (const [id, entry] of this.systems.entries()) {
      if (entry.spec.ownerId === ownerId) {
        this.systems.delete(id);
        count++;
        this.orderDirty = true;
        this.validationDirty = true;
      }
    }
    return count;
  }

  setEnabled(systemId: string, enabled: boolean): void {
    const entry = this.systems.get(systemId);
    if (entry) {
      entry.spec.enabled = enabled;
    }
  }

  get(systemId: string): ScheduledSystem | undefined {
    return this.systems.get(systemId)?.spec;
  }

  getOrderedIds(): string[] {
    this.validateDependencies();
    if (this.orderDirty) this.rebuildOrder();
    return [...this.orderedIds];
  }

  setSpeedMetrics(requested: number, effective: number): void {
    this.requestedSpeed = requested;
    this.effectiveSpeed = effective;
  }

  getSpeedMetrics(): { requestedSpeed: number; effectiveSpeed: number } {
    return {
      requestedSpeed: this.requestedSpeed,
      effectiveSpeed: this.effectiveSpeed,
    };
  }

  getMetrics(): SystemMetricsSnapshot[] {
    if (this.orderDirty) this.rebuildOrder();
    return this.orderedIds
      .map((id) => this.systems.get(id))
      .filter((e): e is InternalSystemEntry => Boolean(e))
      .map((e) => ({
        id: e.spec.id,
        phase: e.spec.phase,
        frequencyHz: e.spec.frequencyHz ?? 20,
        enabled: e.spec.enabled ?? true,
        runCount: e.runCount,
        lastDurationMs: Number(e.lastDurationMs.toFixed(3)),
        ownerId: e.spec.ownerId ?? null,
      }));
  }

  step(tick: number, fixedDt: number, simTimeSeconds: number): void {
    this.validateDependencies();
    if (this.orderDirty) {
      this.rebuildOrder();
    }

    for (const id of this.orderedIds) {
      const entry = this.systems.get(id);
      if (!entry || entry.spec.enabled === false) continue;

      entry.accumulator += fixedDt;
      if (entry.accumulator + 1e-9 < entry.intervalSeconds) continue;

      // Consume accumulated interval (execute once per step cleanly without spiraling)
      const intervals = Math.floor((entry.accumulator + 1e-9) / entry.intervalSeconds);
      const effectiveDt = intervals * entry.intervalSeconds;
      entry.accumulator = Math.max(0, entry.accumulator - effectiveDt);

      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      entry.spec.update({
        tick,
        fixedDt,
        effectiveDt,
        simTimeSeconds,
      });
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      entry.lastDurationMs = Math.max(0, t1 - t0);
      entry.runCount++;
    }
  }

  clear(): void {
    this.systems.clear();
    this.orderedIds = [];
    this.orderDirty = false;
    this.validationDirty = false;
  }

  /** Forward declarations are allowed during registration; execution validates the graph. */
  validateDependencies(): void {
    if (!this.validationDirty) return;
    for (const entry of this.systems.values()) {
      if (!SYSTEM_PHASE_ORDER.includes(entry.spec.phase)) throw new Error(`Invalid phase for system "${entry.spec.id}".`);
      if (!Number.isFinite(entry.spec.frequencyHz ?? 20) || (entry.spec.frequencyHz ?? 20) <= 0) {
        throw new Error(`Invalid frequency for system "${entry.spec.id}".`);
      }
      for (const id of entry.spec.dependencies ?? []) {
        const dependency = this.systems.get(id);
        if (!dependency) throw new Error(`Missing system dependency "${id}" required by "${entry.spec.id}".`);
        if (SYSTEM_PHASE_ORDER.indexOf(dependency.spec.phase) > SYSTEM_PHASE_ORDER.indexOf(entry.spec.phase)) {
          throw new Error(`System "${entry.spec.id}" depends on later phase "${id}".`);
        }
      }
    }
    if (this.orderDirty) this.rebuildOrder();
    this.validationDirty = false;
  }

  reset(): void {
    for (const entry of this.systems.values()) {
      entry.accumulator = 0;
      entry.runCount = 0;
      entry.lastDurationMs = 0;
    }
  }

  private rebuildOrder(): void {
    const result: string[] = [];

    for (const phase of SYSTEM_PHASE_ORDER) {
      const phaseEntries = Array.from(this.systems.values()).filter((e) => e.spec.phase === phase);
      const visiting = new Set<string>();
      const visited = new Set<string>();

      const visit = (entry: InternalSystemEntry, stack: string[]) => {
        const id = entry.spec.id;
        if (visited.has(id)) return;
        if (visiting.has(id)) {
          throw new Error(`Circular system dependency detected: ${[...stack, id].join(' -> ')}`);
        }
        visiting.add(id);

        for (const depId of entry.spec.dependencies ?? []) {
          const dep = this.systems.get(depId);
          if (dep && dep.spec.phase === phase) {
            visit(dep, [...stack, id]);
          }
        }

        visiting.delete(id);
        visited.add(id);
        result.push(id);
      };

      for (const entry of phaseEntries) {
        visit(entry, []);
      }
    }

    this.orderedIds = result;
    this.orderDirty = false;
  }
}
