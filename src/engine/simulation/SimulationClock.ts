export type SimulationTickListener = (tick: number, fixedDtSeconds: number) => void;

export type WorldSeason = 'Spring' | 'Summer' | 'Autumn' | 'Winter';

export interface WorldCalendarState {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  season: WorldSeason;
  totalDays: number;
}

export interface SerializedSimulationClock {
  ticks: number;
  totalSimTimeSeconds: number;
  speedMultiplier: number;
  paused: boolean;
  secondsPerGameDay: number;
}

const SEASONS: ReadonlyArray<WorldSeason> = ['Spring', 'Summer', 'Autumn', 'Winter'];
const MONTHS_PER_SEASON = 3;
const DAYS_PER_MONTH = 10; // 120 game days per year, 30 days per season
const MONTHS_PER_YEAR = 12;

/**
 * Fixed-timestep world simulation clock with backlog protection, calendar progression,
 * single-step support, configurable speed multiplier (0.5x–100x), and state serialization.
 * Decoupled from rendering frame rate so fluids, creatures, settlements, and spells run cleanly.
 */
export class SimulationClock {
  readonly fixedStepSeconds: number;
  readonly tickRateHz: number;
  private secondsPerGameDay: number;
  private paused = true;
  private speedMultiplier = 1;
  private accumulator = 0;
  private ticks = 0;
  private totalSimTimeSeconds = 0;
  private droppedTimeSeconds = 0;
  private lastTickDurationMs = 0;
  private observedWallSeconds = 0;
  private observedSimSeconds = 0;
  private effectiveSpeed = 0;
  private readonly listeners = new Set<SimulationTickListener>();

  constructor(tickRateHz = 20, secondsPerGameDay = 120) {
    this.tickRateHz = Math.max(1, tickRateHz);
    this.fixedStepSeconds = 1 / this.tickRateHz;
    this.secondsPerGameDay = Math.max(10, secondsPerGameDay);
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    if (this.paused !== paused) this.resetSpeedObservation();
    this.paused = paused;
    if (paused) {
      this.accumulator = 0;
    }
  }

  togglePaused(): boolean {
    this.setPaused(!this.paused);
    return this.paused;
  }

  setSpeedMultiplier(mult: number): void {
    if (!Number.isFinite(mult)) return;
    this.speedMultiplier = Math.max(0.5, Math.min(100, mult));
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  getTimingSnapshot() {
    return {
      requestedSpeed: this.speedMultiplier,
      effectiveSpeed: this.paused ? 0 : this.effectiveSpeed,
      backlogSeconds: this.accumulator,
      droppedSeconds: this.droppedTimeSeconds,
      overloaded: this.accumulator > this.fixedStepSeconds + 1e-9 ||
        (!this.paused && this.effectiveSpeed + 0.01 < this.speedMultiplier && this.observedWallSeconds > 0),
    };
  }

  getTickCount(): number {
    return this.ticks;
  }

  getTotalSimTimeSeconds(): number {
    return this.totalSimTimeSeconds;
  }

  getDroppedTimeSeconds(): number {
    return this.droppedTimeSeconds;
  }

  getAccumulatorSeconds(): number {
    return this.accumulator;
  }

  getLastTickDurationMs(): number {
    return this.lastTickDurationMs;
  }

  getSecondsPerGameDay(): number {
    return this.secondsPerGameDay;
  }

  getCalendar(): WorldCalendarState {
    const dayFloat = this.totalSimTimeSeconds / this.secondsPerGameDay;
    const totalDays = Math.floor(dayFloat);
    const dayFraction = dayFloat - totalDays;

    const totalMinutes = Math.floor(dayFraction * 24 * 60);
    const hour = Math.floor(totalMinutes / 60) % 24;
    const minute = totalMinutes % 60;

    const daysPerYear = MONTHS_PER_YEAR * DAYS_PER_MONTH;
    const year = Math.floor(totalDays / daysPerYear) + 1;
    const dayOfYear = totalDays % daysPerYear;
    const monthIndex = Math.floor(dayOfYear / DAYS_PER_MONTH); // 0..11
    const month = monthIndex + 1;
    const day = (dayOfYear % DAYS_PER_MONTH) + 1;
    const season = SEASONS[Math.floor(monthIndex / MONTHS_PER_SEASON) % SEASONS.length];

    return { year, month, day, hour, minute, season, totalDays };
  }

  formatCalendarLabel(): string {
    const c = this.getCalendar();
    const hh = String(c.hour).padStart(2, '0');
    const mm = String(c.minute).padStart(2, '0');
    return `Y${c.year} ${c.season} D${c.day} ${hh}:${mm}`;
  }

  reset(): void {
    this.ticks = 0;
    this.totalSimTimeSeconds = 0;
    this.droppedTimeSeconds = 0;
    this.accumulator = 0;
    this.lastTickDurationMs = 0;
    this.resetSpeedObservation();
  }

  private resetSpeedObservation(): void {
    this.observedWallSeconds = 0;
    this.observedSimSeconds = 0;
    this.effectiveSpeed = 0;
  }

  subscribe(listener: SimulationTickListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Advances exactly one fixed simulation step (useful while paused for debugging/inspection).
   */
  stepOnce(): void {
    this.executeOneTick();
  }

  advance(frameDtSeconds: number): void {
    if (this.paused || !Number.isFinite(frameDtSeconds) || frameDtSeconds <= 0) {
      return;
    }

    // Protect against hidden-tab resume spikes and clamp simulation debt backlog
    const clampedDt = Math.min(0.1, frameDtSeconds);
    const scaledDt = clampedDt * this.speedMultiplier;
    this.droppedTimeSeconds += (frameDtSeconds - clampedDt) * this.speedMultiplier;
    const maxStepsPerFrame = 8;
    const maxAccumulator = this.fixedStepSeconds * maxStepsPerFrame;

    this.accumulator += scaledDt;
    if (this.accumulator > maxAccumulator * 2) {
      this.droppedTimeSeconds += this.accumulator - maxAccumulator;
      this.accumulator = maxAccumulator;
    }

    let steps = 0;
    const batchStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    while (this.accumulator >= this.fixedStepSeconds && steps < maxStepsPerFrame) {
      this.accumulator -= this.fixedStepSeconds;
      this.executeOneTick();
      steps++;
    }
    const batchEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (steps > 0) {
      this.lastTickDurationMs = (batchEnd - batchStart) / steps;
    }

    // Never accumulate unbounded simulation debt across consecutive slow frames
    if (this.accumulator > maxAccumulator) {
      this.droppedTimeSeconds += this.accumulator - maxAccumulator;
      this.accumulator = maxAccumulator;
    }
    // Host elapsed frame time is the denominator; manual stepping is excluded.
    this.observedWallSeconds += frameDtSeconds;
    this.observedSimSeconds += steps * this.fixedStepSeconds;
    this.effectiveSpeed = this.observedSimSeconds / this.observedWallSeconds;
    if (this.observedWallSeconds >= 1) {
      this.observedWallSeconds = 0;
      this.observedSimSeconds = 0;
    }
  }

  private executeOneTick(): void {
    this.ticks++;
    this.totalSimTimeSeconds += this.fixedStepSeconds;
    for (const listener of this.listeners) {
      listener(this.ticks, this.fixedStepSeconds);
    }
  }

  serialize(): SerializedSimulationClock {
    return {
      ticks: this.ticks,
      totalSimTimeSeconds: this.totalSimTimeSeconds,
      speedMultiplier: this.speedMultiplier,
      paused: this.paused,
      secondsPerGameDay: this.secondsPerGameDay,
    };
  }

  restore(state: SerializedSimulationClock): void {
    this.ticks = Math.max(0, Math.floor(state.ticks || 0));
    this.totalSimTimeSeconds = Math.max(
      0,
      Number.isFinite(state.totalSimTimeSeconds)
        ? state.totalSimTimeSeconds
        : this.ticks * this.fixedStepSeconds,
    );
    this.secondsPerGameDay = Math.max(10, state.secondsPerGameDay || this.secondsPerGameDay);
    this.setSpeedMultiplier(state.speedMultiplier ?? 1);
    this.paused = Boolean(state.paused);
    this.accumulator = 0;
    this.droppedTimeSeconds = 0;
    this.lastTickDurationMs = 0;
    this.resetSpeedObservation();
  }
}
