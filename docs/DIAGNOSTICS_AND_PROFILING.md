# Diagnostics and profiling

Implemented measurements include runtime tick/simulation time, requested and observed effective speed, backlog/dropped time/overload, scheduler last execution duration/run count, plugin list, entity count, chunk jobs and render triangle/draw-call counts.

Observed speed is executed simulation seconds divided by host-frame time over a bounded observation window. Paused speed is zero. Manual steps do not represent real-time throughput. Requested 100x is not reported as achieved when catch-up limits execute less.

Scheduler timing uses performance.now (Date.now fallback). Metrics are transient and reset on world reset/load. budgetMs is descriptive metadata and never authorizes random skipping of required systems.

Not implemented: rolling mean/peak/P95 per system, pending navigation workload, incremental AI quotas, worker utilization traces, heap/GPU attribution, dedicated Studio profiler or long-duration leak reports.

[Benchmark JSON](BENCHMARKS.md) contains measured timing distributions and process-wide memory, including the Vite loader. That memory is not isolated engine allocation. Browser screenshots verify rendered state, not a GPU memory bound. Keep passive entity storage performance distinct from real autonomous agent capacity.
