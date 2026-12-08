# Current engine audit

Inspected 2026-12-08 at base commit 33d3f97bd55ee8a0e4d0256a4d8455e51f6cac2c (Unify runtime and modularize Fantasy app). This checkout is the nested Voxel Git repository; the outer directory is not the Git root. No destructive Git operation, commit, push or version bump was made.

## Findings and implemented changes

| Area | Current evidence |
| --- | --- |
| Runtime | FantasyViewport delegates one RAF advance to EngineRuntime; managers live behind optional plugins/services |
| Application edge | Removed engine/core/VoxelEngine application re-export; migrated consumers to apps/fantasy |
| Headless graph | Root SDK/direct runtime exclude concrete renderers, Three, React, Zustand and Fantasy implementations in automated value-import checks |
| Entity boundary | Legacy model projection moved from EntityWorld to modules/ecology; ownerId identifies projected records |
| Registry isolation | Per-runtime default registry; cloned/frozen definitions; two-runtime query isolation test |
| Persistence | GUI v3 and standard-material graphical/headless round trip implemented; generic components/material remap/scheduler remainder absent |
| Verification | 104 tests/25 files, strict checking, production build, both benchmark runners and two isolated Edge browser tests pass; local Chromium download timed out |
| CI | Base commit's old workflow passed; browser/entity jobs now added locally and await a new remote run |

## Remaining high-priority work

1. Versioned component schemas/persistence and explicit legacy precedence.
2. Scheduler authoritative checkpoint state; complete namespaced material remapping and missing-material retention.
3. Registry injection through physics/behaviors/workers/generation/save validation.
4. Calendar/daylight policy, navigation outcomes/caching and deterministic operation budgets.
5. Independent technical Studio and measured profiler.
6. Broader browser controls and long-duration memory/GPU/lifecycle tests.

Some domain implementations remain physically under engine; persistence types retain erased Fantasy imports. Species/RPG/magic/god-power rendering stays optional but not fully relocated. Gameplay cap stays 120. Existing water/glass/AO defects are later rendering work.

npm audit reports three existing development dependency alerts in the Vitest tree; remediation needs a separate verified toolchain upgrade. No force fix was applied. See [known issues](KNOWN_ISSUES.md), [ownership audit](ENTITY_LIFECYCLE.md), [boundaries](ENGINE_BOUNDARIES.md) and [benchmarks](BENCHMARKS.md).

Earlier audit findings are retained in the [Phase I archive](ENGINE_AUDIT_PHASE_I.md). They describe older code and are not the current issue list.
