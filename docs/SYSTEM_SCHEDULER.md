# Scheduling, events and time

Phase order: input, decisions, navigation, movement, physics, world-modifications, gameplay, cleanup, render-sync. Dependencies sort topologically within phases. Missing dependencies, cycles and dependencies on later phases are rejected before execution. Forward declarations are allowed during registration.

## Frequency semantics

Enabled systems accumulate fixed simulation delta. Once due, a system runs once per base tick with effectiveDt equal to whole intervals consumed, retaining fractional remainder. Above-base frequencies receive aggregated elapsed time, not multiple callbacks per tick. Disabled systems accrue no new time and retain existing remainder.

Creation/regeneration resets accumulators and metrics. Load also resets them: fractional scheduler state is not persisted. Regression coverage verifies 350 runs for 7 Hz across 1,000 base 20 Hz ticks; checkpoint continuation at that frequency is not guaranteed.

Default Fantasy steps fluids in physics; settlements, wildlife and magic in gameplay; then entity projection in cleanup. Pack policy can differ from standalone plugin defaults.

## Chronology and metrics

The clock defaults to 20 Hz with bounded catch-up and dropped-time reporting. step advances explicitly; advance consumes wall delta and requested speed. Effective speed measures executed simulation seconds per host second over a bounded observation window. Paused speed is zero; manual steps are excluded. A synthetic overload test distinguishes requested 100x from observed 4x.

Calendar time follows simulation seconds (default 120 s/day). Lighting timeOfDay is separate; automatic progression retains legacy 0.008 cycles/s. Manual lighting changes leave calendar time unchanged but influence night behavior. Policy unification remains open.

System metrics expose id, phase, frequency, enabled, owner, runCount and lastDurationMs. budgetMs does not enforce a limit. Rolling mean/P95, effective per-system frequency, deterministic quotas and pending-work telemetry are planned. Do not skip authoritative systems based on wall-clock duration.

EngineEventBus provides typed lifecycle/tick events plus namespaced events. Plugin disposal removes owner-tagged listeners/systems. These events do not constitute an authoritative replay log.
