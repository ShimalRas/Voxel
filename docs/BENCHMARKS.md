# Benchmarks

Run npm run benchmark and npm run benchmark:entities from the Git root. Supply a dated output path after -- to retain a report. Default latest files are ignored. CI uploads JSON without hardware-dependent timing thresholds.

Reports include Node/OS/CPU/RAM, package version, configuration/seed, plugins, population, warmups, sample counts, mean/median/P95/P99 and process memory. New reports also include base commit/working-tree metadata (BENCHMARK_COMMIT/BENCHMARK_WORKTREE, or GITHUB_SHA in CI). Set these for local runs; null/unspecified is not an inferred Git identity.

## Phase III local measurements - 2026-12-08

Intel Core 5 210H, 12 logical CPUs, approximately 16 GB RAM; Windows x64, Node 26.14.0. Base 33d3f97 with uncommitted boundary changes. Sequential runs; no browser/GPU/real worker timing.

[World/query JSON](../benchmarks/results/2026-12-08-phase3-world-queries.json): 128 x 96 x 128 world, 32-cubed chunks, seed v031-world-query-benchmark, no plugins/entities, three warmups and 20 samples.

| Work per sample | Median ms | P95 ms |
| --- | ---: | ---: |
| Generate four chunks | 12.789 | 13.596 |
| 4,096 procedural samples | 1.548 | 2.469 |
| 1,024 cached surface queries | 0.287 | 0.354 |
| 64 edits and invalidated surface queries | 3.603 | 3.814 |

Checksum 1298955 and all four representative chunk hashes match the Phase II baseline.

[Entity JSON](../benchmarks/results/2026-12-08-phase3-entities.json): passive storage at 100/250/500/1,000 records, plus actual mixed wildlife at 20/60/100. AI scenarios use flat 128 x 128 x 64 worlds, seed phase2-agents-N, full pack with no starter settlement and no vegetation/caves; three warmups, ten measured samples of 20 ticks.

| Requested / initial / final living agents | 20 ticks median ms | P95 ms | JSON serialization median ms | Restore median ms |
| --- | ---: | ---: | ---: | ---: |
| 20 / 20 / 20 | 127.338 | 778.031 | 0.114 | 0.700 |
| 60 / 60 / 60 | 1,102.168 | 1,466.540 | 0.377 | 0.871 |
| 100 / 100 / 100 | 4,256.708 | 5,441.278 | 0.544 | 1.283 |

All scenarios reached 260 ticks. Serialized lengths were 24,398 / 67,705 / 110,192 characters (not measured byte sizes). Component persistence/remapping overhead is not included because those capabilities are not implemented.

For 1,000 passive entities and 1,000 radius queries, indexed median was 2.902 ms versus 2.765 ms for equivalent scans. Results vary by size; the index is not universally faster in this workload. Passive creation/removal, components, transforms and nearest queries are in the JSON. No scaling or cap increase is justified by these reports; the cap remains 120.

## Limits and history

AI state evolves between samples and workloads are not equivalent across population sizes. These scenarios do not benchmark settled economies, construction, large battles or magic-heavy populations. Process memory includes the Vite SSR loader, not isolated engine memory. P99 is the maximum with these sample sizes. Rendering/streaming, lifecycle growth, component persistence and material remapping need separate measurements.

Historical reports are retained: [Phase II entities](../benchmarks/results/2026-12-08-phase2-entities.json), [Phase II world baseline](../benchmarks/results/2026-12-08-phase2-baseline.json), [Phase I baseline](../benchmarks/results/2026-12-08-baseline.json), [Phase I corrected queries](../benchmarks/results/2026-12-08-world-queries.json). Phase I old point/surface queries omitted vegetation/edits, so those timings are not equivalent correctness workloads. Do not infer a performance improvement from machine/cache noise between reports.
