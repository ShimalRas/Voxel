# Voxel project direction

Voxel Engine is a general-purpose modular, browser-first, real-time world simulation engine. Applications opt into domain content. Authoritative simulation stays independent of cameras, UI state and external model providers.

| Product | Purpose | Current state |
| --- | --- | --- |
| Voxel Engine | Reusable world data, generation, entities, scheduling, plugins and persistence | Foundation implemented; v0.3.1 gates open |
| Voxel Studio | Technical inspection, editing, profiling and engine development | Independent application planned; current studio panels serve Fantasy |
| Voxel: Fantasy | Flagship real-time technology demonstrator | Uses one EngineRuntime through application services and viewport |
| Voxel Headless | Renderer-independent simulation and experiments | Runtime/example and graphical interchange tests implemented; CLI planned |
| Voxel AI Lab | Optional external-controller research | Future track; no model/provider dependency |

Terrain Sandbox is the existing independent terrain application. Expanded geography, environmental simulation, inhabitants, large populations and societies follow the [roadmap](DEVELOPMENT_PLAN.md).

Preserve working features and save compatibility through measured increments. Distinguish implemented, verified, transitional and planned capabilities. The package remains v0.3.0 until required release gates pass. No publication or license change is part of this work.
