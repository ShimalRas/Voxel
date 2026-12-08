# Simulation reproducibility

Verified scope: seeded fixed-step workloads in the local Node test environment. This is not a universal cross-browser/platform determinism claim.

The pre-migration Fantasy fixture uses a flat 128 x 128 x 64 world, seed phase2-fantasy-compatibility, no vegetation/caves and synchronous workers. The compatibility test preserves exact initial and 40-tick normalized hashes from the previous facade. Service tests save after 11 ticks, restore into another runtime, advance both 40 ticks and compare wildlife payloads and voxel edits.

Authoritative SpawnManager randomness persists its seed/draw position. Restoration hydrates defaults through a separate seed per entity so it does not consume the restored behavior stream. Save IDs and timestamps are non-authoritative and excluded from comparisons. Procedural generation is seeded; representative chunk SHA-256 hashes remain unchanged.

The current suite also tests construction reservation conservation, night rest, dragon combat and magic terrain effects. Those isolated behavior tests are not checkpoint continuation tests for every subsystem.

## Open determinism gates

- Persist scheduler enabled flags and fractional accumulators. Load currently resets them, so arbitrary 7 Hz checkpoint continuation is not guaranteed.
- Persist generic registered components and relevant pending authoritative work.
- Test checkpoint scenarios separately for resource gathering/hauling, active construction, combat, projectiles, fluids and missing plugins/materials.
- Audit all Math.random call sites by authority, including combat vs cosmetic render effects. The existing fixture does not establish a complete RNG audit.
- Compare workers and supported browser/runtime environments before broadening reproducibility claims.

No wall-clock budget skipping or external inference should enter the authoritative tick. Future external decisions must be recorded and replayed as validated commands. See [scheduler](SYSTEM_SCHEDULER.md) and [external controllers](EXTERNAL_CONTROLLERS.md).
