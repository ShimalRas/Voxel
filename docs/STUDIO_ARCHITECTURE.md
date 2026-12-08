# Voxel Studio architecture

Status: planned. The current default application is Voxel: Fantasy, with editing/inspector panels under src/studio. Terrain Sandbox is a separate minimal application. Neither establishes the requested independent technical Studio.

The next Studio entry should compose EngineRuntime with configurable generic plugins, use the optional graphical SDK and reuse camera/viewport infrastructure without depending on FantasyApplication or its content pack.

Initial technical panels should show real world/chunk state, generic entities/components, plugin metadata, scheduled systems, clock controls, registry definitions and persistence diagnostics. A profiler must use measured system/worker/render values; absent metrics must say unavailable rather than invent activity.

Current reusable capabilities include runtime snapshots, scheduler last-duration/run-count metrics, plugin metadata, component membership, authoritative queries and pause/speed/step controls. Versioned component schemas, rolling metrics and deterministic work budgets remain prerequisites for richer inspection.

Application switching must dispose exactly one runtime/backend/input host and leave one render canvas. Current browser coverage verifies Fantasy/Terrain switching only. Studio startup, generic component editing, repeated switching and GPU/memory behavior are open gates.

Keep Fantasy commands, diplomacy and god-power controls in Fantasy. Studio controls engine state through public capabilities; its UI store must not become an authoritative simulation owner.
