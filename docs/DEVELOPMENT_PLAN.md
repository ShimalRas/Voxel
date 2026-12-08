# Development plan

## Active milestone: v0.3.1 — Unified Runtime and Architectural Separation

The v0.3.0 code is an established feature baseline, not proof that its architectural release gate passed. Stabilize the foundation before adding simulation domains. See [project vision](PROJECT_VISION.md), [boundaries](ENGINE_BOUNDARIES.md) and [migration design](RUNTIME_MIGRATION.md).

| Deliverable | Current status |
| --- | --- |
| Audit and verification baseline | Tested: 72 baseline tests, typecheck and build passed locally |
| Vegetation and procedural query agreement | Implemented and tested: shared stamps, caches, six archetypes, flora, caves, geology and water |
| Authoritative surfaces | Implemented and tested: terrain, solids, building-material roofs, water, walkable floors and invalidation |
| Runtime consolidation | Started: Fantasy shares world data; managers and clock still require ownership switch |
| Unified v3 graphical persistence | Pending: UI migration and actual graphical/headless round trips |
| Spatial integration and entity ownership | Partial baseline: index exists, legacy scans and stale-removal cases remain |
| Authoritative time | Pending: remove fixed wildlife time, reconcile calendar/daylight |
| Active material registry | Partial: world queries/validation fixed; physics, behavior, meshing and save remapping remain |
| Scheduler/clock and navigation | Pending: dependencies, budgets, overload, reset, path results/cache/revisions |
| Lifecycle | Existing regression coverage passes; browser stress and memory measurements pending |
| CI and benchmarks | Added locally; remote CI execution not yet run |

Release gate: Fantasy, Terrain Sandbox and headless execution use one authoritative runtime, preserve features and pass migration acceptance checks. **This increment does not complete v0.3.1.**

## Current long-term roadmap

| Release | Focus | Release gate |
| --- | --- | --- |
| v0.4 | World infrastructure, regional geography, watersheds, rivers/lakes, geology, extensible generation, vegetation, seams and terrain LOD | Coherent deterministic worlds across loading states |
| v0.5 | Fields, climate, weather, seasons, temperature, moisture and vegetation growth | Environmental systems interact with terrain and inhabitants |
| v0.6 | Components, needs, perception, memory, utility AI, tasks, navigation, reproduction, aging and genetics foundations | Coherent autonomous individual life cycles |
| v0.7 | Regions, simulation LOD, aggregate populations, worker processing, regional scheduling and hierarchical navigation | Measured, correct scaling beyond the existing 120-active-entity baseline |
| v0.8 | Inventories, production, trade, construction, settlements, groups, migration and history | Societies develop through real resource/population constraints |
| v0.9 | SDK preparation, plugin tools, Studio profiler, scenarios, headless CLI, experiments and starter applications | New applications use documented public interfaces |
| v1.0 | Stable versioned engine/SDK, persistence, tests, benchmarks, Studio and independent applications | Reliable reusable platform within documented reproducibility limits |

Fantasy demonstrates reusable engine capabilities. Other reference applications are added when required to validate an abstraction. Performance targets remain provisional; this plan authorizes no entity-limit increase, language rewrite, public release or license change.

## Archived plan (superseded)

The following records earlier planning. Its completion labels and release ordering are historical, not current verified status; use the tables above and [FEATURE_PARITY.md](FEATURE_PARITY.md).

## Baseline Milestones (v0.1 — Verified Complete)

| Milestone | Scope | Verification Criteria |
|---|---|---|
| **1. Engine Foundation** | Vite + TS strict + Tailwind setup, types, presets, config validator, coordinate math, voxel registry (IDs 0–35), `Chunk`, `VoxelEditStore` | `tsc --noEmit`, coordinates/registry/config tests |
| **2. Terrain Rendering** | Deterministic PRNG & Simplex/FBM/Ridged noise, elevation, exposed-face & greedy meshing, Three.js viewport & orthographic isometric camera | Single-chunk & multi-chunk seam tests |
| **3. Procedural Worlds** | 6 continental archetypes, climate maps, 14 biomes, geological strata & ores, sea-level water/ice, configurable dimensions & seeds | Seed determinism & height bounds tests |
| **4. World Creation Studio** | Full-viewport studio, TopToolbar, ConfigSidebar, EngineViewport + Compass, InspectorSidebar + Minimap, BottomStatusBar, IndexedDB v1 persistence | Diagnostics readout & camera/tool shortcuts |
| **5. Advanced Terrain & Living Baseline** | 3D caves, cross-chunk vegetation, fluid/granular physics, 15 species (wildlife, 5 sentient races, 3 dragons), elemental magic, unit commander (A*), 16 God powers | 10 test files, 45 passing tests, clean build |
| **6. Worker Performance & Caching** | Async Web Worker pool, transferable buffers, bounded LRU chunk cache, GPU chunk disposal | Async chunk lifecycle & LRU eviction tests |

---

## Voxel World Engine 2.0 Master Release Roadmap

| Release | Title | Scope | Release Gate |
|---|---|---|---|
| **v0.2** | **Engine Stabilization** *(Completed)* | `ENGINE_AUDIT.md`, versioned full-state persistence (`SavedWorldRecordV2`, v1→v2 migration, autosave, Save As, validation), construction site pre-validation & atomic resource reservation/refund, `SimulationClock` backlog clamping + world calendar + single-step, `EntityRenderer`/`EffectsRenderer` GPU leak fixes, `WorkerPool`/`chunkWorker` race fixes, `ChunkManager` unloaded sim-edit persistence, regression tests. | All existing functionality preserved; complete living settlements, entities, clock, fluids, and edits survive save-load round trips & continue running cleanly. |
| **v0.3** | **Reusable Modular Engine Architecture** *(Completed)* | Authoritative `WorldDataStore` & `WorldQueryService`, split chunk services, renderer-independent `EngineRuntime`, `EngineEventBus`, `SystemScheduler`, `PluginManager` + 8 modular plugins, `EntityWorld` + `EntitySpatialIndex`, `ContentRegistry`, modular `v3` persistence, Public SDK (`src/engine/index.ts`), headless mode & Reference App B (`TerrainSandboxApp`). | Two apps + headless runner operate on the same core engine without fantasy leakage while maintaining 100% App A feature parity. |
| **v0.4** | **Geography & Rendering** | Coherent regional world atlas; complete geographical hydrology (watersheds, rivers, lakes, waterfalls); water wave/glass/depth/AO boundary fixes; expanded biome registry & fantasy biomes; geological veins (`geologicalResourceDensity` finite deposits); multi-species flora overhaul; terrain LOD & improved shadows/lighting presets. | Geographically coherent worlds render without chunk/water seams and stay strictly deterministic. |
| **v0.5** | **Living Ecosystems** | Season & weather system (rain, storms, snow, drought) with simulation effects; ecological carrying capacity, vegetation growth & seed dispersal; wildlife reproduction, starvation & expanded fauna. | Ecological populations respond coherently to climate, weather, and food availability. |
| **v0.6** | **Individual Inhabitants** | Persistent inhabitant identities, names, traits, attributes, needs (hunger/thirst/rest), life stages & aging, families/households, professions & skill progression, utility AI & road/bridge pathfinding. | Individual inhabitants live, work, age, form families, and develop skills inside communities. |
| **v0.7** | **Settlements & Economies** | Settlement development tiers (Camp → Metropolis), district planning, full building registry (residential/agriculture/industry/defense/magic), crop agriculture, production chains & crafting, local transport & markets. | Settlements grow through genuine food, housing, labour, and resource constraints. |
| **v0.8** | **Civilizations** | Kingdoms, dynamic territorial influence, migration/colonies, expanded diplomacy (truces, alliances, trade pacts, wars), technology progression, historical event chronicle & Inspector panels. | Multiple civilizations interact through coherent political, economic, and historical systems. |
| **v0.9** | **Fantasy Expansion** | Regional mana fields, 11 magic schools, magical professions & anomalies, dragon life stages & nests, rare named creatures, optional RPG progression & expanded God powers. | Fantasy systems integrate cleanly with world rules, persistence, and budgets. |
| **v1.0** | **Complete World Sandbox** | Unified `WorldRules` & scenario presets, multi-mode studio UX, historical timeline, underground cross-section views, benchmark suite & release documentation. | Complete generated worlds run autonomously, can be edited/commanded at all scales, and save/restore reliably. |
