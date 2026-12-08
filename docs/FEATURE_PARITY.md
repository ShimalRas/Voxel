# Feature parity and release verification

v0.3.1 remains open. No Fantasy feature or active-agent limit was intentionally removed/raised.

| Area | Exercised | Remaining verification |
| --- | --- | --- |
| Generation/queries | Six archetypes, exhaustive point/chunk comparisons, flora/caves/geology/water, original hashes, edited/multiple surfaces | Actual browser worker-count parity and visual seams |
| Runtime migration | Exact seeded initial/40-tick legacy snapshots; one runtime clock/order; full-pack headless | Broader long-running scenarios |
| Services | Command validation, detached snapshots, spawn/remove/name, reservations/refunds, night rest, dragon kinship/combat, spell cost/terrain | Every GUI control wired through these paths |
| Spatial lifecycle | Brute-force radius parity, Transform removal, death/corpse/despawn, direct removal, unload/reset | Remaining global scans and sustained lifecycle stress |
| Persistence | v1/v2 migration unit tests; v3 plugin payloads; real graphical/headless interchange; unknown state re-save/reset | Generic components, changed-ID materials, plugin metadata/config, scheduler remainder, checkpoint scenario matrix |
| Browser | Fantasy/Terrain startup/switching, generation, edits/undo/redo, pause, save/load/export and one render canvas | Cameras, spawning/inspection, commands, construction, god powers, Studio and GPU/memory stress |
| CI | Old workflow success at 33d3f97; browser/entity jobs added locally | New workflow execution for this increment |
| Studio/controller | Design notes only | Independent Studio; optional controller implementation |

Current automated suite: 104 tests across 25 files. Strict checking includes e2e and Playwright configuration. [Testing](TESTING.md) records actual browser execution and environmental limits; a build or stub renderer is not proof of full graphical parity.
