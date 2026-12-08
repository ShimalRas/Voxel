# Voxel Engine project vision

Voxel Engine is a modular, browser-first, real-time world simulation engine. Its specialization is persistent, autonomous, evolving worlds. The engine is the product; fantasy content demonstrates its capabilities.

| Component | Responsibility | Current state |
| --- | --- | --- |
| Voxel Engine | Authoritative world data, generation, entities, scheduling, plugins, persistence and rendering contracts | Foundation implemented; stabilization in progress |
| Voxel Studio | World creation, editing, inspection, simulation controls and diagnostics | Existing Fantasy Studio UI; broader developer tools planned |
| Voxel: Fantasy | Independent fantasy application using the public engine SDK | Existing playable application; runtime migration incomplete |
| Voxel Headless | DOM-free simulation, experiments, tests and benchmarks | Runtime and example implemented; dedicated CLI planned |

Terrain Sandbox is the minimal second application. Ecology, outbreak, urban and worldbuilding applications remain possible future validation environments, not simultaneous development commitments.

Preserve existing functionality and save compatibility through incremental migration. Keep authoritative simulation independent of rendering, camera location and UI state. Implement reusable capabilities once, with application rules and content supplied by optional plugins. Prioritize correctness, deterministic execution within documented limits, measured performance, strict TypeScript checking and maintenance. Distinguish implemented, tested, partial, experimental and planned functionality.

Current work is limited to [v0.3.1 stabilization](DEVELOPMENT_PLAN.md). Workspace restructuring, expanded geography, weather, biological models and new fantasy features follow that foundation. No public release, package publication or licensing change is authorized by this roadmap.

See [engine boundaries](ENGINE_BOUNDARIES.md), [current audit](ENGINE_AUDIT.md), [feature parity](FEATURE_PARITY.md) and [runtime migration](RUNTIME_MIGRATION.md).
