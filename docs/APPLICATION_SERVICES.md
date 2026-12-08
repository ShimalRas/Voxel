# Fantasy application services

Implemented in [FantasyApplication.ts](../src/apps/fantasy/FantasyApplication.ts). createFantasyApplication constructs one EngineRuntime with the optional Fantasy pack and registers FantasyApplicationServices as the fantasy:application service. Services own no simulation models.

The viewport uses services for gameplay changes; React and tools no longer retrieve private managers from the facade.

| Service | Responsibilities |
| --- | --- |
| entities | Detached list/get/query snapshots; spawn, rename, remove, populate |
| commands | Move, attack, gather, build, stance, cancel/clear orders; terrain command interpretation |
| factions | Snapshots, creation, diplomacy and membership |
| settlements | Snapshots, founding, validated building requests and cancellation |
| abilities | Costs, casts, god powers and detached effects |
| simulation | Pause, speed, stepping and daylight |
| persistence | Runtime v3 save/load/export |
| diagnostics | Runtime and service observations |

Commands return the engine's CommandResult union: accepted with a value, or rejected/invalid-target/invalid-entity/unsupported-action/missing-capability/unavailable-resource with a reason. Group commands validate all supplied IDs before mutation and deduplicate IDs. Dragon rally behavior remains part of Fantasy command policy. Ability and construction services enforce existing resource rules.

Snapshots are detached clones; changing one does not command a unit. EntityWorld legacy projections are also not the supported command path. Concrete plugin services remain available internally during migration but are not application SDK guarantees.

Runtime defaults preserve the existing Fantasy scenario: 20 wildlife, a starter settlement and 20 Hz settlement updates, ordered before wildlife/magic. Pack policy options allow headless scenarios without a starter settlement. Standalone plugins retain their own defaults.

[Service tests](../tests/fantasy_services.test.ts) cover snapshots, validation, lifecycle, reservations/refunds, nighttime behavior, guardians/combat, seeded continuation, missing plugin data and magic costs/terrain. [Browser tests](BROWSER_TESTING.md) exercise the graphical persistence path; they do not cover every GUI control.

There is no controller permission or stale-observation policy yet. Do not expose unrestricted service commands to external controllers without the planned [gateway](EXTERNAL_CONTROLLERS.md).
