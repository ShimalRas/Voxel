# Persistence format and compatibility

Graphical Fantasy and EngineRuntime now save modular v3 to IndexedDB (VoxelWorldEngineDB, worlds keyed by id) and portable *.voxelworld.json. Legacy v1/v2 inputs migrate through validateAndMigrateModularRecord. Package/engine version remains 0.3.0; formatVersion is independently 3.

## v3 authority

Core fields: engineVersion, formatVersion, id/name/seed, createdAt/updatedAt, config, generatorId/generatorVersion, materialMapping, sparse edits, serialized clock, timeOfDay/autoDayNight, worldRules, enabledPlugins (id/version), pluginStates.

| Payload | Owner |
| --- | --- |
| Sparse chunk-local edit pairs | VoxelEditStore; includes simulation/build/spell edits |
| Clock/calendar, requested speed and pause | SimulationClock |
| Factions, stockpiles, reservations, settlements/sites/jobs | Civilization plugin |
| Legacy entities and behavior RNG draw position | Wildlife plugin / SpawnManager |
| Fluid metadata and queues | Fluid plugin |
| Active spell/projectile/effect data | Magic plugin |

Rendering objects, DOM, workers and closures are reconstructed rather than serialized.

## Load behavior and limits

v1 has terrain/config only and seeds the compatibility ecosystem once. v2 simulation fields migrate into plugin payloads. v3 restores known plugin state, retains unknown pluginStates for re-save and clears absent old-world state. New world creation clears preserved unknown payloads.

The v3-to-v2 bridge remains a legacy utility and save-summary implementation detail; it cannot retain arbitrary plugin state. The graphical save/load path no longer relies on it.

Validation covers config, edit structure/bounds and existing plugin serializers. Unknown plugin payloads are retained as data, not executed. Plugin schema migration/version/config retention is incomplete: enabled plugin metadata reflects currently registered plugins on re-save, and plugin configurations are not fully serialized.

Generic EntityWorld components are not saved. Scheduler fractional accumulators/enabled state are not saved. materialMapping is recorded but complete remapping across edits/fluids/construction/plugins is absent. Missing-material recovery is not implemented. Do not describe v3 as lossless for arbitrary components or changed numeric registries.

Current deterministic and browser tests use standard material mappings. [Determinism](SIMULATION_DETERMINISM.md) and [browser testing](BROWSER_TESTING.md) distinguish exercised paths from remaining gates. Future additive v3 fields require defaults for old records; incompatible changes require an explicit format migration.
