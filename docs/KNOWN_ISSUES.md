# Known issues

v0.3.1 remains unreleased; package/engine version stays 0.3.0.

- Generic EntityWorld components are not serialized. Registration is a name set without schemas, migrations, hooks or persistence policy. SpawnManager plugin payloads own Fantasy state.
- Scheduler accumulators and enabled state reset on load. Non-dividing-frequency checkpoints can diverge despite correct uninterrupted remainder handling.
- v3 records materialMapping but does not fully remap edits, fluids, construction or plugin data. Missing-material retention is absent. Compatible worlds must retain current numeric IDs.
- Default runtime registry objects/definitions are independent. Fluid simulation, behavior sampling, worker meshing, procedural roles and save validation still retain default/global material assumptions.
- Automatic daylight uses legacy 0.008 cycles/s (125 s/cycle), separately from the default 120 s/calendar day. Lighting adjustments leave calendar time unchanged but affect night-sensitive behavior.
- budgetMs is metadata, not an execution limit. Rolling/P95 metrics and deterministic work queues are absent.
- Navigation is bounded 2.5D A*, without explicit partial/failed outcomes, revision-aware caching or centralized request budgets.
- Citizen, dragon and settlement scans remain partly global. Mixed wildlife benchmarks show costly 100-agent ticks; passive storage capacity does not establish AI capacity. The 120-agent cap is unchanged.
- Dedicated technical Studio, component inspector and profiler are planned. Existing studio panels belong to Fantasy. External controller contracts and inference integrations are not implemented.
- Browser coverage includes startup, generation, edits/undo/redo, pause, v3 save/load/export, graphical/headless interchange and app switching. Camera modes, spawn/inspection, commands, construction, god powers, background recovery and long-running GPU/memory behavior need broader coverage.
- Water/glass/AO seam defects and browser worker-count parity remain open. The production bundle retains its size warning.
- npm audit on 2026-12-08 reported development-tool alerts: @vitest/mocker (moderate), tinypool and inherited vitest (critical). npm proposes a major Vitest upgrade; no force upgrade was applied. See [testing](TESTING.md).
- Expanded CI has not run for this uncommitted increment. The successful workflow at 33d3f97 covers the older job set only.

Historical issues about GUI v2 export, independent Fantasy clocks, fixed wildlife time, stale Transform removal and missing browser automation were resolved in Phase II.
