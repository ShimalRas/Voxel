# Runtime migration status

Phase II at `33d3f97` completed the ownership switch: Fantasy, Terrain and headless hosts construct EngineRuntime. FantasyViewport is a presentation facade; its simulationClock alias refers to runtime.clock.

## Implemented and exercised

- FantasyApplication builds the eight-plugin pack and exposes entity, faction, settlement, command, ability, simulation, persistence and diagnostic services.
- Default policy preserves 20 wildlife, the starter outpost, 20 Hz settlements and legacy tick order.
- Fixed-seed pre-migration initial and 40-tick snapshots still match in the compatibility suite.
- GUI IndexedDB, Save As, autosave and JSON paths use modular v3. Browser tests perform graphical -> headless -> graphical interchange of edits, population payloads, ticks and unknown plugin state.
- Lifecycle reconciliation covers legacy despawn, generic removal, corpse cleanup, reset and plugin disposal. Wildlife perception uses bounded spatial callbacks; some citizen/dragon/settlement scans remain.
- Scheduler dependencies are validated and uninterrupted execution retains non-dividing frequency remainder. Clock diagnostics distinguish requested and observed speed.

## Phase III boundary increment

The facade export moved to the application entry. Graphical SDK exports moved to an optional rendering entry. Legacy entity projection moved outside EntityWorld. Default runtime registries have independent frozen definition objects. Boundary tests check both SDK and direct runtime value-import graphs.

## Open acceptance gates

Generic component schemas/persistence and unknown-component retention; scheduler checkpoint timing; complete namespace material remapping and worker registry synchronization; calendar/daylight policy; explicit navigation outcomes/budgets; independent technical Studio; broader GUI controls and repeated GPU/memory lifecycle verification.

Keep the facade while consumers need it. Current tests do not establish complete v0.3.1 parity. See [parity](FEATURE_PARITY.md), [persistence](PERSISTENCE_FORMAT.md) and [release plan](DEVELOPMENT_PLAN.md).
