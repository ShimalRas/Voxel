# Development plan

Active milestone: v0.3.1, package version still 0.3.0. Phase III is being delivered in coherent verified increments; the full milestone is not complete.

| Increment | Status / next gate |
| --- | --- |
| Verification and boundary audit | Local 104 tests, strict check/build, both benchmarks and two isolated Edge tests pass. Documentation synchronized. Chromium download failed locally; expanded remote CI pending |
| Engine isolation | Reverse application export removed; root SDK and direct runtime graphs exclude Fantasy/Three/UI. Legacy projection externalized. Physical domain extraction and type-only DTO cleanup remain |
| Entity/persistence integrity | Next: versioned component registry, generic component persistence, unknown components, scheduler remainder checkpoints and complete material remapping |
| Simulation/registry reliability | Default definition/query isolation verified. Worker/physics registry injection, calendar/daylight policy, work budgets and navigation result contracts remain |
| Voxel Studio | Independent technical application, inspectors and measured profiler pending |
| External controllers | Optional design documented; no implementation/inference dependency |
| Release verification | Broader GUI parity, lifecycle stress, checkpoint matrix and expanded remote CI still required |

## Release gates

- One runtime and no second Fantasy loop: implemented, with seeded compatibility and service tests.
- Engine-to-application imports prohibited; generic headless value imports exclude content/rendering: automated checks pass. Transitional domain locations/types are documented.
- Graphical v3/headless interchange: exercised with standard materials and plugin-owned entities. Generic components, missing-material recovery and scheduler timing persistence remain open.
- Legacy gameplay is retained by exact seeded compatibility and subsystem tests, but not every GUI control has browser coverage.
- Studio, explicit navigation outcomes, defined chronology, registry/worker independence and broader reproducibility tests remain required.
- Required local checks and an expanded GitHub Actions run must pass before considering a version bump.

The next recommended implementation is [component ownership and persistence](COMPONENT_REGISTRY.md), with scheduler checkpoint state and namespace remapping designed together to avoid duplicate entity/material authority.

## Later milestones

| Release | Focus |
| --- | --- |
| v0.4 | Regional geography, watersheds/rivers/lakes, geology, generation stages, vegetation, rendering seams/LOD |
| v0.5 | Environmental fields, weather/seasons, temperature/moisture, material/vegetation interactions |
| v0.6 | Needs, perception, memory, tasks, professions, life cycles and genetics |
| v0.7 | Regions, simulation LOD, aggregation, workers and hierarchical navigation |
| v0.8 | Resources, production, trade, settlements, organizations, migration and history |
| v0.9 | SDK/plugin tooling, mature Studio, scenarios and headless experiments |
| v1.0 | Stable reusable engine, persistence and verified developer ecosystem |

AI Lab remains an optional parallel research track after controller foundations stabilize. Do not raise the 120-active-agent cap from passive storage measurements or begin broad v0.4 work before foundation gates pass.
