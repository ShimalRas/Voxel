# Headless execution

EngineRuntime and the root SDK initialize in Node without React, Zustand, Three.js, WebGL or a DOM. Architecture tests inspect value imports and initialize independent zero-DOM runtimes. NullRenderBackend is the default.

WorldDataStore/WorldQueryService answer procedural/edited terrain without resident render chunks. Hosts call step(ticks) or advance(dtSeconds), then dispose.

For Fantasy, import createFantasyApplication directly from apps/fantasy/FantasyApplication. It opts into simulation content without creating a viewport. The apps/fantasy barrel also exports the graphical viewport, so headless hosts should use the direct factory entry.

The [headless example](../src/examples/headlessSimulation.ts) covers terrain-only and full-pack operation. [Browser integration](BROWSER_TESTING.md) loads an actual graphical v3 save into the headless factory, advances five ticks and restores it in the GUI.

Current interchange covers plugin-owned Fantasy state, edits and clock with standard numeric materials. Generic component persistence, material remapping and scheduler fractional checkpointing remain open. Reproducibility is limited to [tested seeded workloads](SIMULATION_DETERMINISM.md). A standalone CLI and AI Lab are planned.
