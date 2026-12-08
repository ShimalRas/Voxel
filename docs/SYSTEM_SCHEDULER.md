# System Scheduler & Event Bus (`v0.3`)

## Execution Phases (`SystemScheduler`)

[SystemScheduler.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/core/SystemScheduler.ts) executes enabled systems strictly in deterministic phase order:

1. `input`
2. `decisions`
3. `navigation`
4. `movement`
5. `physics`
6. `world-modifications`
7. `gameplay`
8. `cleanup`
9. `render-sync`

Within each phase, systems are sorted topologically by declared `dependencies` (circular dependencies throw a descriptive cycle error on registration). Each system declares an independent `frequencyHz` (e.g., `20 Hz` movement/physics vs `1–5 Hz` settlements/economy), accumulating fixed deltas cleanly and exposing per-system timing metrics (`runCount`, `lastDurationMs`, `requestedSpeed`, `effectiveSpeed`).

---

## Engine Event Bus (`EngineEventBus`)

[EventBus.ts](file:///c:/Users/shima/Videos/Voxel/src/engine/core/EventBus.ts) provides strongly-typed core engine lifecycle events plus namespaced plugin events (`onCustom` / `emitCustom`):

- `world.created`, `world.loaded`, `world.disposed`
- `voxel.changed`
- `chunk.generated`, `chunk.loaded`, `chunk.unloaded`
- `entity.created`, `entity.removed`, `entity.moved`
- `simulation.tick`, `simulation.paused`, `simulation.resumed`

All listeners can accept an `ownerId` so unloading a plugin automatically removes all of its subscriptions via `events.offOwner(pluginId)`.
