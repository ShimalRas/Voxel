# Benchmarks

Run `npm run benchmark` from the project root. The runner uses installed Vite to load TypeScript in Node, requires no new dependencies, and writes `benchmarks/results/latest.json`. Choose a historical filename with `npm run benchmark -- benchmarks/results/name.json`. CI uploads its report as an artifact; no machine-dependent performance threshold is enforced.

Each run records the engine version, environment, exact CPU/RAM, world configuration/seed, plugin list, entity count, warmup count, operation/sample counts, mean/median/P95/P99, process memory, a deterministic checksum and chunk hashes. Memory is process-wide (including the Vite loader), not a measured engine-only footprint. Twenty measured samples make P99 the maximum observed sample.

## Initial local measurements — 2026-12-08

Hardware: Intel Core 5 210H, 12 logical CPUs, about 16 GB RAM. Node v26.14.0 on Windows x64. No plugins, entities, DOM, GPU or real browser workers are included. The fixed world is 128 × 96 × 128 with 32³ chunks and seed `v031-world-query-benchmark`.

See [baseline JSON](../benchmarks/results/2026-12-08-baseline.json) and [updated JSON](../benchmarks/results/2026-12-08-world-queries.json) for exact measurements. The checked-in reports are local samples, not performance guarantees. Timing noise, caches and machine activity affect results.

| Work per sample | Baseline median ms | Updated median ms |
| --- | ---: | ---: |
| Generate four chunks | 20.904 | 15.439 |
| 4,096 procedural voxel queries | 5.501 | 1.625 |
| 1,024 cached surface queries | 1.053 | 0.349 |
| 64 edits followed by surface queries | 0.186 | 3.737 |

The old point queries omitted vegetation and old surface queries ignored edits. These measurements therefore perform different amounts of correct work and must not be advertised as equivalent speed comparisons. The edit scenario now scans and classifies authoritative columns, which costs more than returning the unchanged procedural height. Both reports retain identical hashes for four representative generated chunks. Changed query checksums are expected from corrected semantics.

The JSON contains the full distributions and is authoritative. Realistic autonomous-agent counts, navigation, mesh generation, browser streaming, persistence, long-duration behavior and repeated regeneration remain benchmark work for subsequent increments.
