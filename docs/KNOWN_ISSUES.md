# Known issues

Current milestone: v0.3.1 in progress. See [audit](ENGINE_AUDIT.md) and [migration gates](RUNTIME_MIGRATION.md).

- Fantasy Studio still owns a legacy simulation clock and concrete managers. Sharing world data is the first migration step, not runtime consolidation.
- Fantasy GUI exports v2; v3-to-v2 bridging can discard unknown plugin state. Full graphical/headless round trips have not been established. Custom entity components are not yet saved by the runtime.
- Material-query injection is fixed, but fluids, behavior sampling, save validation and worker meshing still use global/default material assumptions. Namespace-based restore remapping remains incomplete.
- Wildlife plugin time is fixed at `0.4`; automatic daylight uses a rate separate from the calendar. Runtime speed metrics report requested speed as effective speed.
- Scheduler budgets are metadata; missing and cross-phase dependencies are not validated. Frequency remainder, world-reset accumulators and overload policies need correction.
- Legacy behavior/settlement scans remain. `EntityWorld.removeComponent('Transform')` does not remove the corresponding spatial entry, and the wildlife bridge needs removal reconciliation for despawns. Do not increase the active entity cap as a substitute for this work.
- Navigation remains bounded 2.5D A* with a linear open-set scan, no explicit path outcome, revision cache, multi-floor capability model or request budget.
- Query caches are bounded but rebuild a full column after an edit. Repeated tall-world editing and agent workloads need realistic benchmarks. Building/terrain and water classification limits are documented in [query semantics](AUTHORITATIVE_QUERIES.md).
- Existing lifecycle unit tests cover worker epochs, unloaded edits and geometry reuse; browser memory/GPU stress has not been measured. Water/AO/glass rendering issues remain on the later rendering roadmap.
- The production build retains the existing bundle-size warning. Linting/formatting configuration and browser E2E automation have not been added in this increment.
- Browser verification is pending: the browser connector was unavailable, and automatic approval review rejected selecting an unrelated signed-in Edge window without user approval.

No user saves, release tags, license terms or published deployments were changed.
