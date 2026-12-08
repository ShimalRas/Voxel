# Material registry status

VoxelRegistry maps Uint16 numeric IDs to definitions and namespaced identities. Existing standard IDs 0-35 remain compatible. Definitions include collision, solid/liquid/transparent flags, shape/category, colors, light emission and current physical attributes.

EngineRuntime now creates a separate VoxelRegistry by default. register clones a definition and freezes it (including faceColors), so definitions are not shared mutable objects. Re-register a replacement to advance registry revision and invalidate dependent query caches. Explicitly injecting the same registry into two runtimes intentionally shares it.

Architecture tests construct runtimes with different collision definitions, query the same voxel and verify no cross-runtime mutation. This validates query/definition isolation, not complete physics/worker independence.

## Remaining pipeline work

| Pipeline | Status |
| --- | --- |
| WorldDataStore transaction validation and WorldQueryService classification | Active runtime registry |
| Per-column query cache invalidation | Edit/material/generator revisions |
| Standard terrain generation roles | Existing numeric ID assumptions |
| Fluid simulation and behavior collision sampling | Default/global material assumptions remain |
| Worker generation/meshing/AO/transparency | Registry snapshot synchronization pending |
| Persistence | Mapping exported; full restore remapping absent |
| Construction/plugin/component material references | Remapping contracts pending |

Future role injection should cover air, bedrock, soil, stone, water, ice, sand and vegetation while retaining standard IDs. Implement properties required by actual systems before adding speculative thermal/structural models.

A safe missing-material policy must retain namespace/original data and a recoverable placeholder; silently converting unknown materials to Air is unacceptable. That policy is not implemented. Avoid remapped custom-ID saves until the full remap pipeline is verified.
